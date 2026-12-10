"""One-time ingestion of the PitchPilot knowledge base.

Pulls case studies, proposal responses, and resumes from S3, extracts clean
text, tags each document with a permission level, embeds it with Titan, and
stores everything in a local SQLite file bundled with the agent deployment.

Run manually whenever the source bucket changes:
    uv run python -m knowledge.ingest
"""
import io
import json
import os
import re
import sqlite3
from pathlib import Path

import boto3
import numpy as np
from docx import Document

BUCKET = "accelerator-pitchpilot-hackathon-2026"
PREFIXES = {
    "case_study": "knowledge-base/CaseStudy/",
    "proposal": "knowledge-base/ProposalResponses/",
    "resume": "knowledge-base/Resumes/",
}

# These two files are catalog/index tables (title + client + function only),
# not individual evidence documents. The individual files under the same
# prefix carry the actual case study / proposal content, so the catalogs are
# skipped to avoid embedding low-information duplicates of what's already
# indexed from the individual docs.
SKIP_FILES = {"Credential-1.docx", "ProposalResponse-1.docx"}

EMBED_MODEL_ID = "amazon.titan-embed-text-v2:0"
REGION = os.getenv("AWS_REGION", "us-west-2")

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge.db"

# None of the source docx files carry permission metadata natively. This
# fixed set exercises the "respect document permissions and exclude
# restricted material" must-have end to end — adjust freely for testing.
RESTRICTED_DOCS = {
    "Credential-13.docx",
    "Credential-77.docx",
    "ProposalResponse-5.docx",
    "Resource-9.docx",
}


def permission_for(filename: str) -> str:
    return "restricted" if filename in RESTRICTED_DOCS else "public"


def _natural_key(filename: str):
    match = re.search(r"(\d+)", filename)
    return (int(match.group(1)) if match else 0, filename)


def list_docs(s3):
    """Yield (source_type, key, filename), sorted for stable short-ID assignment."""
    paginator = s3.get_paginator("list_objects_v2")
    for source_type, prefix in PREFIXES.items():
        docs = []
        for page in paginator.paginate(Bucket=BUCKET, Prefix=prefix):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                filename = key.rsplit("/", 1)[-1]
                if not filename.endswith(".docx") or filename in SKIP_FILES:
                    continue
                docs.append((key, filename))
        for key, filename in sorted(docs, key=lambda kv: _natural_key(kv[1])):
            yield source_type, key, filename


def extract_text(docx_bytes: bytes) -> str:
    """Extract paragraphs and table rows in document order, as readable lines."""
    doc = Document(io.BytesIO(docx_bytes))
    lines = []
    body = doc.element.body
    tables_by_elem = {t._element: t for t in doc.tables}
    paras_by_elem = {p._element: p for p in doc.paragraphs}
    for child in body.iterchildren():
        if child in paras_by_elem:
            text = paras_by_elem[child].text.strip()
            if text:
                lines.append(text)
        elif child in tables_by_elem:
            table = tables_by_elem[child]
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells]
                if any(cells):
                    lines.append(" | ".join(cells))
    return "\n".join(lines)


def embed(bedrock_runtime, text: str) -> np.ndarray:
    resp = bedrock_runtime.invoke_model(
        modelId=EMBED_MODEL_ID,
        body=json.dumps({"inputText": text[:8000]}),
    )
    payload = json.loads(resp["body"].read())
    return np.array(payload["embedding"], dtype=np.float32)


def main():
    s3 = boto3.client("s3", region_name=REGION)
    bedrock_runtime = boto3.client("bedrock-runtime", region_name=REGION)

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()
    conn = sqlite3.connect(DB_PATH)
    conn.execute("""
        CREATE TABLE documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            short_id TEXT NOT NULL UNIQUE,
            source_type TEXT NOT NULL,
            doc_key TEXT NOT NULL UNIQUE,
            filename TEXT NOT NULL,
            title TEXT,
            permission_level TEXT NOT NULL,
            full_text TEXT NOT NULL,
            embedding BLOB NOT NULL
        )
    """)

    # Stable, UI-facing citation IDs: LIB-#### for case studies & proposals
    # (the "approved library"), EXP-#### for resumes (the "experts dataset").
    lib_counter = 0
    exp_counter = 0

    total = 0
    for source_type, key, filename in list_docs(s3):
        obj = s3.get_object(Bucket=BUCKET, Key=key)
        text = extract_text(obj["Body"].read())
        if not text.strip():
            print(f"skip (empty): {key}")
            continue
        title = text.split("\n", 1)[0][:120]
        permission_level = permission_for(filename)
        vec = embed(bedrock_runtime, text)

        if source_type == "resume":
            exp_counter += 1
            short_id = f"EXP-{exp_counter:04d}"
        else:
            lib_counter += 1
            short_id = f"LIB-{lib_counter:04d}"

        conn.execute(
            "INSERT INTO documents (short_id, source_type, doc_key, filename, title, permission_level, full_text, embedding) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (short_id, source_type, key, filename, title, permission_level, text, vec.tobytes()),
        )
        total += 1
        if total % 20 == 0:
            conn.commit()
            print(f"...{total} ingested")

    conn.commit()
    counts = conn.execute("SELECT source_type, permission_level, COUNT(*) FROM documents GROUP BY 1, 2").fetchall()
    conn.close()
    print(f"Done. {total} documents ingested into {DB_PATH}")
    for row in counts:
        print(f"  {row[0]:12s} {row[1]:10s} {row[2]}")


if __name__ == "__main__":
    main()

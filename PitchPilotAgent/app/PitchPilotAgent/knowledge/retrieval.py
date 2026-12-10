"""Query-time retrieval over the local knowledge base built by ingest.py.

Loads all document embeddings into memory once per process and does cosine
similarity search in numpy — the corpus (a few hundred short documents) is
small enough that this needs no vector database.
"""
import json
import os
import sqlite3
from dataclasses import dataclass
from pathlib import Path

import boto3
import numpy as np

EMBED_MODEL_ID = "amazon.titan-embed-text-v2:0"
REGION = os.getenv("AWS_REGION", "us-west-2")
DB_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge.db"

_bedrock_runtime = None


def _get_bedrock_runtime():
    global _bedrock_runtime
    if _bedrock_runtime is None:
        _bedrock_runtime = boto3.client("bedrock-runtime", region_name=REGION)
    return _bedrock_runtime


def embed_query(text: str) -> np.ndarray:
    resp = _get_bedrock_runtime().invoke_model(
        modelId=EMBED_MODEL_ID,
        body=json.dumps({"inputText": text[:8000]}),
    )
    payload = json.loads(resp["body"].read())
    return np.array(payload["embedding"], dtype=np.float32)


@dataclass
class Document:
    id: int
    short_id: str
    source_type: str
    doc_key: str
    filename: str
    title: str
    permission_level: str
    full_text: str
    embedding: np.ndarray


class KnowledgeBase:
    """Loaded once per process; cheap to keep resident (a few MB)."""

    def __init__(self, db_path: Path = DB_PATH):
        if not db_path.exists():
            raise FileNotFoundError(
                f"Knowledge base not found at {db_path}. Run `uv run python -m knowledge.ingest` first."
            )
        conn = sqlite3.connect(db_path)
        rows = conn.execute(
            "SELECT id, short_id, source_type, doc_key, filename, title, permission_level, full_text, embedding FROM documents"
        ).fetchall()
        conn.close()
        self.documents = [
            Document(
                id=r[0],
                short_id=r[1],
                source_type=r[2],
                doc_key=r[3],
                filename=r[4],
                title=r[5],
                permission_level=r[6],
                full_text=r[7],
                embedding=np.frombuffer(r[8], dtype=np.float32),
            )
            for r in rows
        ]

    def search(self, query: str, source_types=None, top_k: int = 5, include_restricted: bool = False):
        """Return the top_k documents most similar to query, filtered by permission and type."""
        candidates = [
            d for d in self.documents
            if (source_types is None or d.source_type in source_types)
            and (include_restricted or d.permission_level == "public")
        ]
        if not candidates:
            return []
        query_vec = embed_query(query)
        query_norm = query_vec / (np.linalg.norm(query_vec) + 1e-9)
        scored = []
        for d in candidates:
            doc_norm = d.embedding / (np.linalg.norm(d.embedding) + 1e-9)
            score = float(np.dot(query_norm, doc_norm))
            scored.append((score, d))
        scored.sort(key=lambda x: x[0], reverse=True)
        return scored[:top_k]

    def excluded_count(self, query: str, source_types=None, top_k: int = 5) -> int:
        """How many otherwise-relevant restricted docs were excluded — for gap reporting."""
        with_restricted = self.search(query, source_types, top_k=top_k, include_restricted=True)
        restricted_in_top = [d for score, d in with_restricted if d.permission_level == "restricted"]
        return len(restricted_in_top)


_kb = None


def get_kb() -> KnowledgeBase:
    global _kb
    if _kb is None:
        _kb = KnowledgeBase()
    return _kb

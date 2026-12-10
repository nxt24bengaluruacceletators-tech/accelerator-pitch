from botocore.config import Config as BotocoreConfig
from strands.models.bedrock import BedrockModel

GUARDRAIL_ID = "yx814ai5ltkb"
GUARDRAIL_VERSION = "2"


def load_model() -> BedrockModel:
    """Get Bedrock model client using IAM credentials.

    read_timeout is raised from the 120s default — drafting the story outline
    calls submit_pitch_pack with a large structured payload, which can run past
    120s of stream inactivity and was timing out every analysis in production.
    """
    return BedrockModel(
        model_id="global.anthropic.claude-sonnet-4-5-20250929-v1:0",
        guardrail_id=GUARDRAIL_ID,
        guardrail_version=GUARDRAIL_VERSION,
        guardrail_trace="enabled",
        guardrail_redact_output=True,
        boto_client_config=BotocoreConfig(read_timeout=300, connect_timeout=30),
    )

// Shared AgentCore backend configuration — same backend as headstart-ui (v1).
// These are workshop-provisioned resources; never recreate them here.
export const REGION = 'us-west-2'
export const USER_POOL_ID = 'us-west-2_VnROKLpbw'
export const USER_POOL_CLIENT_ID = '4bb31p5uuet02a6lka1tjcdknf'
export const IDENTITY_POOL_ID = 'us-west-2:859eb77e-e3a5-4c37-906f-c8c32eedcf3b'
export const DDB_TABLE = 'PitchPilotApp'

const AGENT_RUNTIME_ARN =
  'arn:aws:bedrock-agentcore:us-west-2:077870616908:runtime/PitchPilotAgent_PitchPilotAgent-0D8HaJEu5T'

export const AGENT_URL = `https://bedrock-agentcore.${REGION}.amazonaws.com/runtimes/${encodeURIComponent(
  AGENT_RUNTIME_ARN,
)}/invocations?qualifier=DEFAULT`

export const USER_POOL_PROVIDER = `cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`

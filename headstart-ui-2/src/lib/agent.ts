import { AGENT_URL } from '../config'
import type { PitchPack } from '../types'

export type AgentEvent =
  | { kind: 'toolStart'; name: string }
  | { kind: 'pitchPack'; pack: PitchPack }
  | { kind: 'done' }

interface ToolUseStart {
  contentBlockStart?: { start?: { toolUse?: { name?: string } } }
  pitchPack?: PitchPack
}

/** Streams progress + the final structured pack from the deployed PitchPilotAgent. */
export async function* runRfpAnalysis(
  idToken: string,
  sessionId: string,
  rfpText: string,
): AsyncGenerator<AgentEvent> {
  const resp = await fetch(AGENT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'X-Amzn-Bedrock-AgentCore-Runtime-Session-Id': sessionId,
    },
    body: JSON.stringify({ rfp: rfpText }),
  })
  if (!resp.ok || !resp.body) {
    throw new Error(`Agent call failed: ${resp.status} ${await resp.text()}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      let parsed: { event?: ToolUseStart }
      try {
        parsed = JSON.parse(line.slice(6))
      } catch {
        continue
      }
      const event = parsed.event
      if (!event) continue
      if (event.pitchPack) {
        yield { kind: 'pitchPack', pack: event.pitchPack }
      }
      const toolName = event.contentBlockStart?.start?.toolUse?.name
      if (toolName) {
        yield { kind: 'toolStart', name: toolName }
      }
    }
  }
  yield { kind: 'done' }
}

export const TOOL_LABELS: Record<string, string> = {
  search_case_studies_and_proposals: 'Searching the approved library',
  match_experts: 'Matching experts to documented skills',
  submit_pitch_pack: 'Checking every claim has a source',
}

import { AGENT_URL } from '../config'
import type { PitchPack } from '../types'

export type AgentEvent =
  | { kind: 'toolStart'; name: string }
  | { kind: 'pitchPack'; pack: PitchPack }
  | { kind: 'done' }

/** Calls the deployed PitchPilotAgent with RFP text and streams progress + the final structured pack. */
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
      let obj: { event?: Record<string, unknown> }
      try {
        obj = JSON.parse(line.slice(6))
      } catch {
        continue
      }
      const event = obj.event ?? {}
      if (event.pitchPack) {
        yield { kind: 'pitchPack', pack: event.pitchPack as PitchPack }
      }
      const toolUse = (event.contentBlockStart as any)?.start?.toolUse
      if (toolUse?.name) {
        yield { kind: 'toolStart', name: toolUse.name as string }
      }
    }
  }
  yield { kind: 'done' }
}

import { AGENT_URL } from '../config'
import type { IndustryInsights, PitchPack } from '../types'

export type AgentEvent =
  | { kind: 'toolStart'; name: string }
  | { kind: 'pitchPack'; pack: PitchPack }
  | { kind: 'error'; message: string }
  | { kind: 'done' }

export interface FormattedSlide {
  title: string
  bullets: string[]
}

/** Sends already-approved export slides to the agent's format_pitch_pack_for_export
 * tool and returns its export-ready slide plan. Throws on any failure — callers
 * should fall back to the raw unformatted slides rather than block export. */
export async function formatSlidesForExport(
  idToken: string,
  sessionId: string,
  slides: { title: string; lines: string[] }[],
): Promise<FormattedSlide[]> {
  const resp = await fetch(AGENT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'X-Amzn-Bedrock-AgentCore-Runtime-Session-Id': sessionId,
    },
    body: JSON.stringify({ slides }),
  })
  if (!resp.ok || !resp.body) {
    throw new Error(`Agent call failed: ${resp.status} ${await resp.text()}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let slidePlan: FormattedSlide[] | null = null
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
      if (Array.isArray(event.slidePlan)) {
        slidePlan = event.slidePlan as FormattedSlide[]
      }
    }
  }
  if (!slidePlan) {
    throw new Error('Agent did not return a slidePlan')
  }
  return slidePlan
}

/** Sends the client's industry/geography/business context to the agent's
 * search_industry_news + submit_industry_insights tools and returns the
 * researched result (with any ungrounded-citation warnings). Throws on any
 * failure — callers should show an error rather than fabricate a result. */
export async function researchIndustryInsights(
  idToken: string,
  sessionId: string,
  context: string,
): Promise<{ insights: IndustryInsights; groundingWarnings: string[] }> {
  const resp = await fetch(AGENT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'X-Amzn-Bedrock-AgentCore-Runtime-Session-Id': sessionId,
    },
    body: JSON.stringify({ industry_research: context }),
  })
  if (!resp.ok || !resp.body) {
    throw new Error(`Agent call failed: ${resp.status} ${await resp.text()}`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let insights: IndustryInsights | null = null
  let groundingWarnings: string[] = []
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
      if (event.industryInsights) {
        insights = event.industryInsights as IndustryInsights
        groundingWarnings = (event.groundingWarnings as string[]) ?? []
      }
    }
  }
  if (!insights) {
    throw new Error('Agent did not return industryInsights')
  }
  return { insights, groundingWarnings }
}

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
      const errorMessage = (event.error as { message?: string } | undefined)?.message
      if (errorMessage) {
        yield { kind: 'error', message: errorMessage }
      }
      const toolUse = (event.contentBlockStart as any)?.start?.toolUse
      if (toolUse?.name) {
        yield { kind: 'toolStart', name: toolUse.name as string }
      }
    }
  }
  yield { kind: 'done' }
}

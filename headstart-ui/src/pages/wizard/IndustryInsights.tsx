import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { useAuth } from '../../state/AuthContext'
import { researchIndustryInsights } from '../../lib/agent'
import { WarnIcon, SparkleIcon, LinkIcon } from '../../components/Icons'

export function IndustryInsights() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { record, loading, setIndustryInsights } = usePackWizard()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  async function handleGenerate() {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      const context = [
        ...record!.pack.rfp_analysis.client_goals.map((g) => g.text),
        ...record!.pack.rfp_analysis.scope_of_work.map((s) => s.text),
      ].join('\n')
      if (!context.trim()) {
        setError('No RFP analysis found yet for this pack — run the analysis step first.')
        return
      }
      const { insights, groundingWarnings } = await researchIndustryInsights(session.idToken, `${packId}-insights`, context)
      setWarnings(groundingWarnings)
      await setIndustryInsights(insights)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Industry insights research failed.')
    } finally {
      setBusy(false)
    }
  }

  const insights = record.industryInsights

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Industry insights"
        description="Recent industry trends and opportunities relevant to this client, researched live from the web."
        step={6}
      >
        <div className="mb-4 flex items-start gap-2 rounded-card border border-border bg-status-gap-bg px-3 py-3 text-small text-status-gap-fg">
          <WarnIcon className="mt-0.5 flex-none" />
          AI-generated research. Every trend and source link below came from a live web search — check the links
          before quoting a statistic to a client. Recommendations marked "AI recommendation" are judgment, not a
          sourced fact.
        </div>

        {warnings.length > 0 && (
          <div className="mb-4 rounded-card border border-status-gap-fg bg-status-gap-bg px-3 py-3 text-small text-status-gap-fg">
            {warnings.length} citation{warnings.length === 1 ? '' : 's'} could not be verified against the search
            results and may be inaccurate — treat with extra caution.
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-card border border-status-gap-fg bg-status-gap-bg px-3 py-3 text-small text-status-gap-fg">
            {error}
          </div>
        )}

        {!insights ? (
          <div className="rounded-card border border-border bg-bg-surface p-8 text-center">
            <SparkleIcon className="mx-auto mb-3 text-brand-accent" />
            <p className="mb-4 text-body text-text-secondary">
              No industry insights generated yet for this pack.
            </p>
            <Button variant="primary" disabled={busy} onClick={() => void handleGenerate()}>
              {busy ? 'Researching…' : 'Generate industry insights'}
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-2">Industry overview</div>
              <p className="text-body text-text-secondary">{insights.industry_overview}</p>
            </div>

            <div>
              <div className="text-body-medium mb-2">Top industry trends</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {insights.trends.map((t, i) => (
                  <div key={i} className="rounded-card border border-border bg-bg-surface p-4">
                    <div className="text-small-medium mb-1">{t.name}</div>
                    <p className="mb-2 text-small text-text-secondary">{t.description}</p>
                    <p className="mb-2 text-small text-text-tertiary italic">{t.why_it_matters}</p>
                    <a
                      href={t.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-small text-brand-accent hover:underline"
                    >
                      <LinkIcon /> Source
                    </a>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-2">Business opportunities</div>
              <ul className="list-disc space-y-1 pl-5 text-body text-text-secondary">
                {insights.business_opportunities.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-2">Recommendations for this pitch</div>
              <ul className="space-y-2">
                {insights.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-body text-text-secondary">
                    <span
                      className={`mt-0.5 flex-none rounded-chip px-2 py-0.5 text-caption ${
                        r.basis === 'sourced' ? 'bg-status-verified-bg text-status-verified-fg' : 'bg-bg-muted text-text-tertiary'
                      }`}
                    >
                      {r.basis === 'sourced' ? 'Sourced' : 'AI recommendation'}
                    </span>
                    {r.text}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-2">Sources</div>
              <ul className="space-y-1">
                {insights.sources.map((s, i) => (
                  <li key={i} className="text-small">
                    <a href={s.url} target="_blank" rel="noreferrer" className="text-brand-accent hover:underline">
                      {s.title ?? s.url}
                    </a>
                    {s.published_at && <span className="ml-2 text-text-tertiary">{s.published_at}</span>}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" disabled={busy} onClick={() => void handleGenerate()}>
                {busy ? 'Researching…' : 'Regenerate'}
              </Button>
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-start">
          <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/review`)}>
            Back to review
          </Button>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}

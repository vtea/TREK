import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send, AlertTriangle } from 'lucide-react'
import { CollabChatAiContent } from '../Collab/CollabChatAiContent'
import { useTranslation } from '../../i18n'
import TravelPlanHtmlPreview from './TravelPlanHtmlPreview'
import type { TrekPlan, TravelPlanChatMessage } from '@trek/shared'
import { trekPlanReadinessCheck } from '@trek/shared'
import type { TravelPlanStatusPhase, TravelPlanToolAction } from './useTravelPlanChat'

interface TravelPlanPanelProps {
  available: boolean
  messages: TravelPlanChatMessage[]
  draftPlan: TrekPlan | null
  warnings: string[]
  text: string
  setText: (v: string) => void
  sending: boolean
  streamingText: string
  pendingTools: string[]
  toolActions: TravelPlanToolAction[]
  statusPhase: TravelPlanStatusPhase
  statusRound: number
  statusMaxRounds: number
  onSend: () => void
  onFillGaps?: () => void
}

export default function TravelPlanPanel({
  available,
  messages,
  draftPlan,
  warnings,
  text,
  setText,
  sending,
  streamingText,
  pendingTools,
  toolActions,
  statusPhase,
  statusRound,
  statusMaxRounds,
  onSend,
  onFillGaps,
}: TravelPlanPanelProps) {
  const { t } = useTranslation()

  const progressLabel = pendingTools.length > 0
    ? undefined
    : statusPhase === 'round' && statusRound > 0 && statusMaxRounds > 0
      ? t('travelPlan.status.round', { round: statusRound, maxRounds: statusMaxRounds })
      : t('travelPlan.status.thinking')

  if (!available) {
    return (
      <p className="text-sm text-content-muted py-8 text-center">
        {t('travelPlan.unavailable')}
      </p>
    )
  }

  const readiness = draftPlan ? trekPlanReadinessCheck(draftPlan) : null
  const noSearchWarning = warnings.includes('travelPlan.preview.noExternalSearch')
  const otherWarnings = warnings.filter(w => w !== 'travelPlan.preview.noExternalSearch')

  return (
    <div className="flex flex-col lg:flex-row gap-4 min-h-[420px]">
      <div className="flex-1 flex flex-col min-w-0 border border-edge rounded-xl overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[280px] max-h-[50vh] lg:max-h-none">
          {messages.length === 0 && !streamingText && (
            <p className="text-sm text-content-muted">{t('travelPlan.placeholder')}</p>
          )}
          {messages.map((m, i) => (
            <div key={`${m.role}-${i}`} className={m.role === 'user' ? 'text-right' : ''}>
              <div
                className={`inline-block max-w-[95%] text-left px-3 py-2 rounded-xl text-sm ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-surface-secondary text-content border border-edge'
                }`}
              >
                {m.role === 'assistant' ? (
                  <CollabChatAiContent text={m.content} />
                ) : (
                  m.content
                )}
              </div>
            </div>
          ))}
          {(sending || streamingText) && (
            <div>
              <div className="inline-block min-w-[200px] max-w-[95%] px-3 py-2 rounded-xl bg-surface-secondary border border-edge overflow-hidden">
                {sending && (
                  <div className="h-0.5 -mx-3 -mt-2 mb-2 bg-edge overflow-hidden">
                    <div className="h-full w-1/3 bg-slate-400 animate-[travelPlanIndeterminate_1.2s_ease-in-out_infinite]" />
                  </div>
                )}
                <CollabChatAiContent
                  text={streamingText}
                  actions={toolActions}
                  streaming={sending}
                />
                {sending && (
                  <div className="mt-1.5 text-xs text-content-muted italic">
                    {pendingTools.length > 0
                      ? t('travelPlan.status.toolRunning', { tool: pendingTools[pendingTools.length - 1] })
                      : progressLabel}
                  </div>
                )}
              </div>
              <style>{`
                @keyframes travelPlanIndeterminate {
                  0% { transform: translateX(-100%); }
                  100% { transform: translateX(400%); }
                }
              `}</style>
            </div>
          )}
        </div>
        <div className="p-3 border-t border-edge flex gap-2">
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onSend()
              }
            }}
            rows={2}
            placeholder={t('travelPlan.placeholder')}
            className="flex-1 resize-none rounded-lg border border-edge px-3 py-2 text-sm bg-surface-card text-content"
            disabled={sending}
          />
          <button
            type="button"
            onClick={onSend}
            disabled={sending || !text.trim()}
            className="self-end px-3 py-2 rounded-lg bg-slate-900 text-white disabled:opacity-40 flex items-center gap-1 text-sm"
          >
            <Send size={16} />
            {t('travelPlan.send')}
          </button>
        </div>
      </div>

      <div className="lg:w-[42%] flex flex-col border border-edge rounded-xl min-h-[200px]">
        <div className="p-4 border-b border-edge">
          <h3 className="text-sm font-semibold text-content">{t('travelPlan.preview.title')}</h3>
        </div>

        {!draftPlan ? (
          <p className="text-sm text-content-muted flex-1 p-4">{t('travelPlan.preview.empty')}</p>
        ) : (
          <div className="flex-1 overflow-y-auto text-sm flex flex-col min-h-0 p-2 space-y-2">
            {noSearchWarning && (
              <div className="flex gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg mx-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>
                  {t('travelPlan.preview.noExternalSearch')}{' '}
                  <Link to="/settings?tab=integrations" className="underline font-medium">
                    {t('travelPlan.preview.openIntegrations')}
                  </Link>
                </span>
              </div>
            )}

            {readiness && onFillGaps && (
              <div className="text-xs space-y-1 border border-edge rounded-lg p-2 mx-2">
                <div className="font-medium text-content">{t('travelPlan.preview.checklist')}</div>
                <div className={
                  !readiness.transport ? 'text-amber-600'
                    : readiness.transportQuality === 'verified' ? 'text-emerald-600' : 'text-amber-600'
                }>
                  {!readiness.transport ? '○' : readiness.transportQuality === 'verified' ? '✓' : '~'}{' '}
                  {readiness.transportQuality === 'verified'
                    ? t('travelPlan.preview.check.transportVerified')
                    : readiness.transport
                      ? t('travelPlan.preview.check.transportEstimated')
                      : t('travelPlan.preview.check.transport')}
                </div>
                {([
                  ['accommodation', t('travelPlan.preview.check.accommodation'), readiness.accommodation],
                  ['budget', t('travelPlan.preview.check.budget'), readiness.budget],
                  ['dayNotes', t('travelPlan.preview.check.tips'), readiness.dayNotes],
                ] as const).map(([key, label, ok]) => (
                  <div key={key} className={ok ? 'text-emerald-600' : 'text-amber-600'}>
                    {ok ? '✓' : '○'} {label}
                  </div>
                ))}
                {(!readiness.transport || !readiness.accommodation || !readiness.budget
                  || readiness.transportQuality !== 'verified') && (
                  <button type="button" onClick={onFillGaps} className="text-xs underline mt-1">
                    {t('travelPlan.preview.fillGaps')}
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 min-h-0 flex flex-col">
              <TravelPlanHtmlPreview plan={draftPlan} compact />
            </div>

            {otherWarnings.length > 0 && (
              <div className="text-amber-700 dark:text-amber-400 text-xs px-2 pb-2">
                <div className="font-medium">{t('travelPlan.preview.warnings')}</div>
                <ul className="list-disc pl-4">{otherWarnings.map((w, i) => (
                  <li key={i}>{w.startsWith('travelPlan.') ? t(w) : w}</li>
                ))}</ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

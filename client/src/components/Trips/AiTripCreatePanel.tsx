import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle } from 'react'
import type { TrekPlan } from '@trek/shared'
import { useTravelPlanChat } from './useTravelPlanChat'

const TravelPlanPanel = lazy(() => import('./TravelPlanPanel'))

export type AiTripCreatePanelHandle = {
  reset: () => void
}

type Props = {
  onDraftPlanChange?: (plan: TrekPlan | null) => void
}

const AiTripCreatePanel = forwardRef<AiTripCreatePanelHandle, Props>(function AiTripCreatePanel(
  { onDraftPlanChange },
  ref,
) {
  const travelChat = useTravelPlanChat()

  useImperativeHandle(ref, () => ({ reset: travelChat.reset }), [travelChat.reset])

  useEffect(() => {
    onDraftPlanChange?.(travelChat.draftPlan)
  }, [travelChat.draftPlan, onDraftPlanChange])

  return (
    <Suspense fallback={<p className="text-sm text-content-muted py-8 text-center">…</p>}>
      <TravelPlanPanel
        available={travelChat.available}
        messages={travelChat.messages}
        draftPlan={travelChat.draftPlan}
        warnings={travelChat.warnings}
        text={travelChat.text}
        setText={travelChat.setText}
        sending={travelChat.sending}
        streamingText={travelChat.streamingText}
        pendingTools={travelChat.pendingTools}
        toolActions={travelChat.toolActions}
        statusPhase={travelChat.statusPhase}
        statusRound={travelChat.statusRound}
        statusMaxRounds={travelChat.statusMaxRounds}
        onSend={() => void travelChat.send()}
        onFillGaps={travelChat.fillGaps}
      />
    </Suspense>
  )
})

export default AiTripCreatePanel

import { useCallback, useEffect, useRef, useState } from 'react'
import { travelPlanApi } from '../../api/client'
import { useTranslation } from '../../i18n'
import { useToast } from '../shared/Toast'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import type { TrekPlan, TravelPlanChatMessage } from '@trek/shared'
import { trekPlanFillGapsPrompt, trekPlanReadinessCheck } from '@trek/shared'

const SEND_DEBOUNCE_MS = 300

export type TravelPlanToolAction = { tool: string; label: string; success: boolean }
export type TravelPlanStatusPhase = 'analyzing' | 'round' | 'generating' | null

function translateToolLabel(raw: string, t: (key: string) => string): string {
  const [key, ...rest] = raw.split(': ')
  if (key.startsWith('travelPlan.')) {
    const translated = t(key)
    return rest.length ? `${translated}: ${rest.join(': ')}` : translated
  }
  return raw
}

export function useTravelPlanChat() {
  const { t } = useTranslation()
  const toast = useToast()
  const [available, setAvailable] = useState(false)
  const [messages, setMessages] = useState<TravelPlanChatMessage[]>([])
  const [draftPlan, setDraftPlan] = useState<TrekPlan | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [pendingTools, setPendingTools] = useState<string[]>([])
  const [toolActions, setToolActions] = useState<TravelPlanToolAction[]>([])
  const [statusPhase, setStatusPhase] = useState<TravelPlanStatusPhase>(null)
  const [statusRound, setStatusRound] = useState(0)
  const [statusMaxRounds, setStatusMaxRounds] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const lastSendAtRef = useRef(0)
  const sendingRef = useRef(false)

  useEffect(() => {
    travelPlanApi.available()
      .then(r => setAvailable(r.configured))
      .catch(() => setAvailable(false))
    return () => { abortRef.current?.abort() }
  }, [])

  const runChat = useCallback(async (
    nextMessages: TravelPlanChatMessage[],
    plan: TrekPlan | null,
  ) => {
    setSending(true)
    sendingRef.current = true
    setStreamingText('')
    setPendingTools([])
    setToolActions([])
    setStatusPhase('analyzing')
    setStatusRound(0)
    setStatusMaxRounds(0)

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac

    let assistantText = ''
    let planUpdated = false
    try {
      for await (const ev of travelPlanApi.chat(
        { messages: nextMessages, draftPlan: plan ?? undefined },
        ac.signal,
      )) {
        if (ev.type === 'delta' && typeof ev.text === 'string') {
          assistantText += ev.text
          setStreamingText(assistantText)
        } else if (ev.type === 'status') {
          const phase = ev.phase as TravelPlanStatusPhase
          if (phase) setStatusPhase(phase)
          if (typeof ev.round === 'number') setStatusRound(ev.round)
          if (typeof ev.maxRounds === 'number') setStatusMaxRounds(ev.maxRounds)
        } else if (ev.type === 'tool') {
          const name = String(ev.name || '')
          const label = typeof ev.label === 'string' && ev.label
            ? translateToolLabel(ev.label, t)
            : name
          if (ev.status === 'running') {
            setPendingTools(prev => [...prev, label])
          } else {
            setPendingTools(prev => prev.filter(n => n !== label && n !== name))
            if (ev.status === 'done') {
              setToolActions(prev => [...prev, { tool: name, label, success: true }])
            } else if (ev.status === 'error') {
              setToolActions(prev => [...prev, {
                tool: name,
                label: label || t('collab.ai.toolFailed'),
                success: false,
              }])
            }
          }
        } else if (ev.type === 'plan' && ev.plan) {
          planUpdated = true
          setStreamingText('')
          setDraftPlan(ev.plan as TrekPlan)
          if (Array.isArray(ev.warnings)) setWarnings(ev.warnings as string[])
        } else if (ev.type === 'error') {
          throw new Error(String(ev.error || 'common.error'))
        }
      }
      if (planUpdated) {
        setMessages(prev => [...prev, { role: 'assistant' as const, content: t('travelPlan.planUpdatedSummary') }].slice(-20))
      } else if (assistantText.trim()) {
        setMessages(prev => [...prev, { role: 'assistant' as const, content: assistantText }].slice(-20))
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        toast.error(getTranslatedApiErrorMessage(t, err, 'common.error'))
      }
    } finally {
      setStreamingText('')
      setPendingTools([])
      setToolActions([])
      setStatusPhase(null)
      setStatusRound(0)
      setStatusMaxRounds(0)
      setSending(false)
      sendingRef.current = false
    }
  }, [t, toast])

  const send = useCallback(async (overrideText?: string) => {
    const trimmed = (overrideText ?? text).trim()
    if (!trimmed || sending || sendingRef.current) return
    const now = Date.now()
    if (now - lastSendAtRef.current < SEND_DEBOUNCE_MS) return
    lastSendAtRef.current = now

    if (!available) {
      toast.error(t('travelPlan.unavailable'))
      return
    }

    const last = messages[messages.length - 1]
    if (last?.role === 'user' && last.content === trimmed) return

    const userMsg: TravelPlanChatMessage = { role: 'user', content: trimmed }
    const nextMessages = [...messages, userMsg].slice(-20)
    setMessages(nextMessages)
    if (!overrideText) setText('')
    await runChat(nextMessages, draftPlan)
  }, [available, draftPlan, messages, runChat, sending, t, text, toast])

  const fillGaps = useCallback(() => {
    if (!draftPlan || sending) return
    const r = trekPlanReadinessCheck(draftPlan)
    const missing: string[] = []
    if (!r.transport) missing.push(t('travelPlan.fillGap.transport'))
    else if (r.transportQuality === 'estimated') missing.push(t('travelPlan.fillGap.transportVerified'))
    if (!r.accommodation) missing.push(t('travelPlan.fillGap.accommodation'))
    if (!r.budget) missing.push(t('travelPlan.fillGap.budget'))
    if (!r.dayNotes) missing.push(t('travelPlan.fillGap.dayNotes'))
    if (!missing.length) return
    void send(trekPlanFillGapsPrompt(missing))
  }, [draftPlan, send, sending, t])

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setMessages([])
    setDraftPlan(null)
    setWarnings([])
    setText('')
    setStreamingText('')
    setPendingTools([])
    setToolActions([])
    setStatusPhase(null)
    setStatusRound(0)
    setStatusMaxRounds(0)
  }, [])

  return {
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
    send,
    fillGaps,
    reset,
  }
}

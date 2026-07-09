import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { collabApi, healthApi } from '../../api/client'
import { useSettingsStore } from '../../store/settingsStore'
import { useCanDo } from '../../store/permissionsStore'
import { useTripStore } from '../../store/tripStore'
import { addListener, removeListener } from '../../api/websocket'
import { useTranslation } from '../../i18n'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import { useToast } from '../shared/Toast'
import { getMentionQuery, hasAiMention, stripAiMention, isAiMessage } from './CollabChat.helpers'
import type { ChatView, CollabChatMessage, ViewBucket } from './CollabChat.types'

function toastAiError(
  toast: { error: (msg: string) => void },
  t: (key: string, params?: Record<string, string | number>) => string,
  errorKey: string,
  detail?: unknown,
) {
  const base = getTranslatedApiErrorMessage(t, new Error(errorKey), 'collab.ai.failed')
  const extra = typeof detail === 'string' ? detail.trim() : ''
  toast.error(extra ? `${base}: ${extra}` : base)
}

const emptyBucket = (): ViewBucket => ({ messages: [], hasMore: false, loaded: false })

function normalizeMessages(data: unknown): CollabChatMessage[] {
  const raw = Array.isArray(data) ? data : (data as { messages?: CollabChatMessage[] })?.messages || []
  return raw.map(m => (m as CollabChatMessage & { deleted?: boolean }).deleted ? { ...m, _deleted: true } : m)
}

function viewForMessage(msg: CollabChatMessage): ChatView {
  return msg.visibility === 'private' ? 'private' : 'team'
}

export function useCollabChat(
  tripId: number | string,
  currentUser: { id: number },
  _tripMembers: unknown[] = [],
  collabAiEnabled = false,
) {
  const { t } = useTranslation()
  const toast = useToast()
  const is12h = useSettingsStore(s => s.settings.time_format) === '12h'
  const can = useCanDo()
  const trip = useTripStore((s) => s.trip)
  const canEdit = can('collab_edit', trip)

  const [buckets, setBuckets] = useState<Record<ChatView, ViewBucket>>({
    team: emptyBucket(),
    private: emptyBucket(),
  })
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<CollabChatMessage | null>(null)
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [reactMenu, setReactMenu] = useState<{ msgId: number; x: number; y: number } | null>(null)
  const [deletingIds, setDeletingIds] = useState(new Set<number>())
  const deleteTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  const [aiAvailable, setAiAvailable] = useState(false)
  const [privateAiMode, setPrivateAiMode] = useState(false)
  const [chatView, setChatView] = useState<ChatView>('team')
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [streamingAi, setStreamingAi] = useState<{ text: string; actions: { tool: string; label: string; success: boolean }[] } | null>(null)
  const [streamingVisibility, setStreamingVisibility] = useState<ChatView | null>(null)
  const [pendingTools, setPendingTools] = useState<string[]>([])
  const [pendingUserText, setPendingUserText] = useState<string | null>(null)
  const [pendingUserVisibility, setPendingUserVisibility] = useState<ChatView | null>(null)

  const chatViewRef = useRef(chatView)
  chatViewRef.current = chatView
  const aiAbortRef = useRef<AbortController | null>(null)

  const patchBucket = useCallback((view: ChatView, patch: Partial<ViewBucket>) => {
    setBuckets(prev => ({ ...prev, [view]: { ...prev[view], ...patch } }))
  }, [])

  const appendToBucket = useCallback((view: ChatView, msg: CollabChatMessage) => {
    setBuckets(prev => {
      const bucket = prev[view]
      if (bucket.messages.some(m => m.id === msg.id)) return prev
      return { ...prev, [view]: { ...bucket, messages: [...bucket.messages, msg] } }
    })
  }, [])

  const updateMessageInBuckets = useCallback((msgId: number, updater: (m: CollabChatMessage) => CollabChatMessage) => {
    setBuckets(prev => {
      const next = { ...prev }
      for (const view of ['team', 'private'] as ChatView[]) {
        const bucket = prev[view]
        if (!bucket.messages.some(m => m.id === msgId)) continue
        next[view] = {
          ...bucket,
          messages: bucket.messages.map(m => m.id === msgId ? updater(m) : m),
        }
      }
      return next
    })
  }, [])

  useEffect(() => {
    if (!collabAiEnabled) { setAiAvailable(false); return }
    healthApi.featuresMe().then(f => setAiAvailable(!!f.collabAiConfigured)).catch(() => setAiAvailable(false))
  }, [collabAiEnabled])

  useEffect(() => {
    return () => {
      deleteTimersRef.current.forEach(clearTimeout)
      aiAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    setBuckets({ team: emptyBucket(), private: emptyBucket() })
  }, [tripId])

  const containerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const emojiBtnRef = useRef<HTMLButtonElement>(null)
  const isAtBottom = useRef(true)

  const currentBucket = buckets[chatView]
  const messages = currentBucket.messages
  const hasMore = currentBucket.hasMore

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current
    if (!el) return
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior }))
  }, [])

  const checkAtBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    isAtBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }, [])

  /* ── load messages per view ── */
  useEffect(() => {
    if (currentBucket.loaded) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const vis = chatView
    collabApi.getMessages(tripId, undefined, vis).then(data => {
      if (cancelled) return
      const msgs = normalizeMessages(data)
      patchBucket(vis, { messages: msgs, hasMore: msgs.length >= 100, loaded: true })
      setLoading(false)
      setTimeout(() => scrollToBottom(), 30)
    }).catch(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [tripId, chatView, currentBucket.loaded, patchBucket, scrollToBottom])

  /* ── load more ── */
  const handleLoadMore = useCallback(async () => {
    const bucket = buckets[chatView]
    if (loadingMore || bucket.messages.length === 0) return
    setLoadingMore(true)
    const el = scrollRef.current
    const prevHeight = el ? el.scrollHeight : 0
    const vis = chatView
    try {
      const data = await collabApi.getMessages(tripId, String(bucket.messages[0]?.id), vis)
      const older = normalizeMessages(data)
      if (older.length === 0) {
        patchBucket(vis, { hasMore: false })
      } else {
        setBuckets(prev => ({
          ...prev,
          [vis]: {
            ...prev[vis],
            messages: [...older, ...prev[vis].messages],
            hasMore: older.length >= 100,
          },
        }))
        requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevHeight })
      }
    } catch { /* ignore */ } finally { setLoadingMore(false) }
  }, [tripId, loadingMore, buckets, chatView, patchBucket])

  /* ── websocket ── */
  useEffect(() => {
    const handler = (event: { type: string; tripId?: number | string; message?: CollabChatMessage; messageId?: number; reactions?: unknown }) => {
      if (event.type === 'collab:message:created' && String(event.tripId) === String(tripId) && event.message) {
        const msg = event.message
        const view = viewForMessage(msg)
        appendToBucket(view, msg)
        if (view === chatViewRef.current && isAtBottom.current) setTimeout(() => scrollToBottom('smooth'), 30)
      }
      if (event.type === 'collab:message:deleted' && String(event.tripId) === String(tripId) && event.messageId) {
        updateMessageInBuckets(event.messageId, m => ({ ...m, _deleted: true }))
        if (isAtBottom.current) setTimeout(() => scrollToBottom('smooth'), 50)
      }
      if (event.type === 'collab:message:reacted' && String(event.tripId) === String(tripId) && event.messageId) {
        updateMessageInBuckets(event.messageId, m => ({ ...m, reactions: event.reactions as CollabChatMessage['reactions'] }))
      }
    }
    addListener(handler)
    return () => removeListener(handler)
  }, [tripId, scrollToBottom, appendToBucket, updateMessageInBuckets])

  const resizeTextarea = useCallback(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    const h = Math.min(ta.scrollHeight, 100)
    ta.style.height = h + 'px'
    ta.style.overflowY = ta.scrollHeight > 100 ? 'auto' : 'hidden'
  }, [])

  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value)
    resizeTextarea()
    const cursor = e.target.selectionStart ?? e.target.value.length
    setMentionQuery(getMentionQuery(e.target.value, cursor))
  }, [resizeTextarea])

  const insertMention = useCallback((mention: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const cursor = ta.selectionStart ?? text.length
    const before = text.slice(0, cursor).replace(/@\w*$/, '')
    const after = text.slice(cursor)
    const next = before + mention + after
    setText(next)
    setMentionQuery(null)
    requestAnimationFrame(() => {
      ta.focus()
      const pos = before.length + mention.length
      ta.setSelectionRange(pos, pos)
      resizeTextarea()
    })
  }, [text, resizeTextarea])

  const sendAiMessage = useCallback(async (rawText: string, visibility: ChatView) => {
    const body = stripAiMention(rawText) || rawText.trim()
    if (!body) return
    if (visibility === 'private' && chatViewRef.current === 'team') {
      setChatView('private')
      setPrivateAiMode(true)
    }
    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller
    setSending(true)
    setText('')
    setMentionQuery(null)
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setPendingUserText(body)
    setPendingUserVisibility(visibility)
    setStreamingVisibility(visibility)
    setStreamingAi({ text: '', actions: [] })
    setPendingTools([])
    isAtBottom.current = true
    setTimeout(() => scrollToBottom('smooth'), 30)
    const toolCounts = new Map<string, number>()
    try {
      const payload = {
        text: body,
        visibility,
        reply_to: replyTo?.id ?? null,
      }
      for await (const event of collabApi.aiChat(tripId, payload, controller.signal)) {
        if (event.type === 'delta' && typeof event.text === 'string') {
          setStreamingAi(prev => ({ text: (prev?.text || '') + event.text, actions: prev?.actions || [] }))
          if (isAtBottom.current) setTimeout(() => scrollToBottom('smooth'), 20)
        }
        if (event.type === 'tool') {
          const name = String(event.name || '')
          if (event.status === 'running') {
            toolCounts.set(name, (toolCounts.get(name) || 0) + 1)
            setPendingTools(prev => [...prev, name])
          } else {
            const count = toolCounts.get(name) || 0
            if (count <= 1) toolCounts.delete(name)
            else toolCounts.set(name, count - 1)
            setPendingTools(prev => {
              const idx = prev.lastIndexOf(name)
              if (idx < 0) return prev
              return [...prev.slice(0, idx), ...prev.slice(idx + 1)]
            })
            if (event.status === 'done') {
              if ((event as { error?: boolean }).error) {
                setStreamingAi(prev => ({
                  text: prev?.text || '',
                  actions: [...(prev?.actions || []), { tool: name, label: t('collab.ai.toolFailed'), success: false }],
                }))
              } else if (event.label) {
                setStreamingAi(prev => ({
                  text: prev?.text || '',
                  actions: [...(prev?.actions || []), { tool: name, label: String(event.label), success: true }],
                }))
              }
            }
          }
        }
        if (event.type === 'done') {
          const view = visibility
          if (event.userMessage) appendToBucket(view, event.userMessage as CollabChatMessage)
          if (event.aiMessage) appendToBucket(view, event.aiMessage as CollabChatMessage)
        }
        if (event.type === 'error') {
          toastAiError(toast, t, String(event.error || 'collab.ai.failed'), event.detail)
        }
      }
      setText('')
      setReplyTo(null)
      setShowEmoji(false)
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
      isAtBottom.current = true
      setTimeout(() => scrollToBottom('smooth'), 50)
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return
      toast.error(getTranslatedApiErrorMessage(t, err, 'collab.ai.failed'))
    } finally {
      if (aiAbortRef.current === controller) aiAbortRef.current = null
      // Do not append a fake local user bubble on failure — only server `done` persists messages.
      setStreamingAi(null)
      setStreamingVisibility(null)
      setPendingUserText(null)
      setPendingUserVisibility(null)
      setPendingTools([])
      setSending(false)
    }
  }, [tripId, replyTo, scrollToBottom, toast, t, appendToBucket])

  const handleSend = useCallback(async () => {
    const body = text.trim()
    if (!body || sending) return

    const usePrivate = privateAiMode || chatView === 'private'
    const useAi = aiAvailable && (usePrivate || hasAiMention(body))

    if (useAi) {
      await sendAiMessage(body, usePrivate ? 'private' : 'team')
      return
    }

    setSending(true)
    try {
      const payload: { text: string; reply_to?: number } = { text: body }
      if (replyTo) payload.reply_to = replyTo.id
      const data = await collabApi.sendMessage(tripId, payload)
      if (data?.message) {
        appendToBucket('team', data.message as CollabChatMessage)
      }
      setText('')
      setReplyTo(null)
      setShowEmoji(false)
      setMentionQuery(null)
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
      isAtBottom.current = true
      setTimeout(() => scrollToBottom('smooth'), 50)
    } catch {
      toast.error(t('common.error'))
    } finally {
      setSending(false)
    }
  }, [text, sending, privateAiMode, chatView, aiAvailable, sendAiMessage, replyTo, tripId, scrollToBottom, toast, t, appendToBucket])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (mentionQuery !== null) {
      if (e.key === 'Escape') {
        e.preventDefault()
        setMentionQuery(null)
        return
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        insertMention('@ai ')
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend, mentionQuery, insertMention])

  const handleDelete = useCallback(async (msgId: number) => {
    requestAnimationFrame(() => {
      setDeletingIds(prev => new Set(prev).add(msgId))
    })
    const timer = setTimeout(async () => {
      try {
        await collabApi.deleteMessage(tripId, msgId)
        updateMessageInBuckets(msgId, m => ({ ...m, _deleted: true }))
      } catch { toast.error(t('common.error')) }
      setDeletingIds(prev => { const s = new Set(prev); s.delete(msgId); return s })
    }, 400)
    deleteTimersRef.current.push(timer)
  }, [tripId, toast, t, updateMessageInBuckets])

  const handleReact = useCallback(async (msgId: number, emoji: string) => {
    setReactMenu(null)
    try {
      const data = await collabApi.reactMessage(tripId, msgId, emoji)
      updateMessageInBuckets(msgId, m => ({ ...m, reactions: data.reactions }))
    } catch { toast.error(t('common.error')) }
  }, [tripId, toast, t, updateMessageInBuckets])

  const handleEmojiSelect = useCallback((emoji: string) => {
    setText(prev => prev + emoji)
    textareaRef.current?.focus()
  }, [])

  const isOwn = (msg: CollabChatMessage) => !isAiMessage(msg) && String(msg.user_id) === String(currentUser.id)

  const isEmojiOnly = (txt: string) => {
    const emojiRegex = /^(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}[️]?(?:‍\p{Extended_Pictographic}[️]?)*){1,3}$/u
    return emojiRegex.test(txt.trim())
  }

  const placeholder = useMemo(() => {
    if (privateAiMode || chatView === 'private') return t('collab.ai.placeholderPrivate')
    if (aiAvailable) return t('collab.ai.placeholderTeam')
    return t('collab.chat.placeholder')
  }, [privateAiMode, chatView, aiAvailable, t])

  const showStreaming = streamingAi && streamingVisibility === chatView
  const showPendingUser = pendingUserText && pendingUserVisibility === chatView

  return {
    currentUser, tripId, t, is12h, can, trip, canEdit,
    messages,
    loading, hasMore, loadingMore, text, setText,
    replyTo, setReplyTo, hoveredId, setHoveredId, sending, showEmoji, setShowEmoji,
    reactMenu, setReactMenu, deletingIds,
    containerRef, scrollRef, textareaRef, emojiBtnRef,
    scrollToBottom, checkAtBottom, handleLoadMore, handleTextChange, handleSend,
    handleKeyDown, handleDelete, handleReact, handleEmojiSelect, isOwn, isEmojiOnly,
    aiAvailable, privateAiMode, setPrivateAiMode, chatView, setChatView,
    mentionQuery, setMentionQuery, insertMention,
    streamingAi: showStreaming ? streamingAi : null,
    pendingUserText: showPendingUser ? pendingUserText : null,
    pendingTools, placeholder,
  }
}

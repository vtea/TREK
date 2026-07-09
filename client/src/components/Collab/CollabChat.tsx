import ReactDOM from 'react-dom'
import { ArrowUp, Reply, Smile, Sparkles, X } from 'lucide-react'
import type { User } from '../../types'
import { useCollabChat } from './useCollabChat'
import { ChatMessages } from './CollabChatMessages'
import { EmojiPicker } from './CollabChatEmojiPicker'
import { ReactionMenu } from './CollabChatReactionMenu'
import { CollabChatMentionPicker } from './CollabChatMentionPicker'
import type { TripMember } from './CollabChat.types'

interface CollabChatProps {
  tripId: number
  currentUser: User
  tripMembers?: TripMember[]
  collabAiEnabled?: boolean
}

export default function CollabChat({ tripId, currentUser, tripMembers = [], collabAiEnabled = false }: CollabChatProps) {
  const S = useCollabChat(tripId, currentUser, tripMembers, collabAiEnabled)
  const {
    t, canEdit, loading, replyTo, setReplyTo, text, sending, showEmoji, setShowEmoji,
    reactMenu, setReactMenu, containerRef, textareaRef, emojiBtnRef,
    handleTextChange, handleSend, handleKeyDown, handleReact,
    aiAvailable, privateAiMode, setPrivateAiMode, chatView, setChatView,
    mentionQuery, insertMention, placeholder,
  } = S

  if (loading) {
    return (
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 24, height: 24, border: '2px solid var(--border-faint)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    )
  }

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden', position: 'relative', minHeight: 0, height: '100%' }}>
      {aiAvailable && (
        <div style={{
          flexShrink: 0, display: 'flex', gap: 4, padding: '8px 12px 0',
          borderBottom: '1px solid var(--border-faint)',
        }}>
          {(['team', 'private'] as const).map(view => (
            <button
              key={view}
              type="button"
              onClick={() => {
                setChatView(view)
                if (view === 'private') setPrivateAiMode(true)
                else setPrivateAiMode(false)
              }}
              style={{
                flex: 1, padding: '6px 10px', borderRadius: 10, border: 'none', cursor: 'pointer',
                fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
                background: chatView === view ? 'var(--bg-secondary)' : 'transparent',
                color: chatView === view ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {view === 'team' ? t('collab.ai.tabTeam') : t('collab.ai.tabPrivate')}
            </button>
          ))}
        </div>
      )}

      <ChatMessages {...S} />

      {/* Composer */}
      <div style={{ flexShrink: 0, paddingTop: 8, paddingLeft: 12, paddingRight: 12, borderTop: '1px solid var(--border-faint)' }} className="pb-3 bg-surface-card">
        {replyTo && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8,
            padding: '6px 10px', borderRadius: 10, background: 'var(--bg-secondary)',
            borderLeft: '3px solid #007AFF', fontSize: 'calc(12px * var(--fs-scale-body, 1))', color: 'var(--text-muted)',
          }}>
            <Reply size={12} style={{ flexShrink: 0, opacity: 0.5 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
              <strong>{replyTo.username}</strong>: {(replyTo.text || '').slice(0, 60)}
            </span>
            <button onClick={() => setReplyTo(null)} style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text-faint)',
              display: 'flex', flexShrink: 0,
            }}>
              <X size={14} />
            </button>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
          {canEdit && (
            <button ref={emojiBtnRef} onClick={() => setShowEmoji(!showEmoji)} style={{
              width: 34, height: 34, borderRadius: '50%', border: 'none',
              background: showEmoji ? 'var(--bg-hover)' : 'transparent',
              color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', padding: 0, flexShrink: 0, transition: 'background 0.15s',
            }}>
              <Smile size={20} />
            </button>
          )}

          {aiAvailable && canEdit && chatView === 'team' && (
            <button
              type="button"
              title={t('collab.ai.privateToggle')}
              onClick={() => setPrivateAiMode(!privateAiMode)}
              style={{
                width: 34, height: 34, borderRadius: '50%', border: 'none',
                background: privateAiMode ? 'linear-gradient(135deg, rgba(0,122,255,0.15), rgba(88,86,214,0.15))' : 'transparent',
                color: privateAiMode ? '#5856D6' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', padding: 0, flexShrink: 0, transition: 'background 0.15s',
              }}
            >
              <Sparkles size={18} />
            </button>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            disabled={!canEdit}
            style={{
              flex: 1, resize: 'none', border: '1px solid var(--border-primary)', borderRadius: 20,
              padding: '8px 14px', fontSize: 'calc(14px * var(--fs-scale-body, 1))', lineHeight: 1.4, fontFamily: 'inherit',
              background: 'var(--bg-input)', color: 'var(--text-primary)', outline: 'none',
              maxHeight: 100, overflowY: 'hidden',
              opacity: canEdit ? 1 : 0.5,
            }}
            placeholder={placeholder}
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
          />

          {canEdit && (
            <button onClick={handleSend} disabled={!text.trim() || sending} style={{
              width: 34, height: 34, borderRadius: '50%', border: 'none',
              background: text.trim() ? '#007AFF' : 'var(--border-primary)',
              color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: text.trim() && !sending ? 'pointer' : 'default', flexShrink: 0,
              transition: 'background 0.15s',
            }}>
              {sending ? (
                <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
              ) : (
                <ArrowUp size={18} strokeWidth={2.5} />
              )}
            </button>
          )}
        </div>
      </div>

      {mentionQuery !== null && aiAvailable && canEdit && (
        <CollabChatMentionPicker
          query={mentionQuery}
          onSelect={insertMention}
        />
      )}

      {showEmoji && <EmojiPicker onSelect={S.handleEmojiSelect} onClose={() => setShowEmoji(false)} anchorRef={emojiBtnRef} containerRef={containerRef} />}

      {reactMenu && ReactDOM.createPortal(
        <ReactionMenu x={reactMenu.x} y={reactMenu.y} onReact={(emoji) => handleReact(reactMenu.msgId, emoji)} onClose={() => setReactMenu(null)} />,
        document.body
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}

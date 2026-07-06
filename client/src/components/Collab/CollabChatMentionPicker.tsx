import { Sparkles } from 'lucide-react'
import { useTranslation } from '../../i18n'
import { AI_MENTION } from './CollabChat.helpers'

interface MentionOption {
  id: string
  label: string
  subtitle?: string
}

interface CollabChatMentionPickerProps {
  query: string
  onSelect: (mention: string) => void
  anchorBottom?: number
}

export function CollabChatMentionPicker({ query, onSelect, anchorBottom = 52 }: CollabChatMentionPickerProps) {
  const { t } = useTranslation()
  const options: MentionOption[] = [
    { id: 'ai', label: 'AI', subtitle: t('collab.ai.mentionSubtitle') },
  ].filter(o => o.label.toLowerCase().includes(query) || 'ai'.includes(query))

  if (!options.length) return null

  return (
    <div style={{
      position: 'absolute', left: 12, right: 12, bottom: anchorBottom, zIndex: 20,
      background: 'var(--bg-surface, var(--surface-card))', border: '1px solid var(--border-primary)',
      borderRadius: 12, boxShadow: '0 4px 20px rgba(0,0,0,0.12)', overflow: 'hidden', maxHeight: 180,
    }}>
      {options.map(opt => (
        <button
          key={opt.id}
          type="button"
          onMouseDown={e => {
            e.preventDefault()
            onSelect(`${AI_MENTION} `)
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 12px',
            border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left',
            fontFamily: 'inherit',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
        >
          <div style={{
            width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #007AFF, #5856D6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Sparkles size={14} color="#fff" />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{opt.label}</div>
            {opt.subtitle && (
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{opt.subtitle}</div>
            )}
          </div>
        </button>
      ))}
    </div>
  )
}

export default CollabChatMentionPicker

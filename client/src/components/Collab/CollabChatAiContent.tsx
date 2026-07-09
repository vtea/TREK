import Markdown from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'

interface AiAction {
  tool: string
  label: string
  success: boolean
  detail?: string
}

interface CollabChatAiContentProps {
  text: string
  actions?: AiAction[]
  streaming?: boolean
  thinkingLabel?: string
}

export function CollabChatAiContent({ text, actions, streaming, thinkingLabel }: CollabChatAiContentProps) {
  const showThinking = streaming && !text && !actions?.length
  return (
    <div style={{ fontSize: 'calc(14px * var(--fs-scale-body, 1))', lineHeight: 1.5 }}>
      <div className="collab-ai-markdown" style={{ wordBreak: 'break-word' }}>
        {showThinking ? (
          <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
            {thinkingLabel || '…'}
            <span style={{
              display: 'inline-block', width: 6, height: 14, marginLeft: 2,
              background: 'var(--text-muted)', animation: 'collabAiBlink 1s step-end infinite',
              verticalAlign: 'text-bottom',
            }} />
          </span>
        ) : (
          <>
            <Markdown rehypePlugins={[rehypeSanitize]}>{text}</Markdown>
            {streaming && (
              <span style={{
                display: 'inline-block', width: 6, height: 14, marginLeft: 2,
                background: 'var(--text-muted)', animation: 'collabAiBlink 1s step-end infinite',
                verticalAlign: 'text-bottom',
              }} />
            )}
          </>
        )}
      </div>
      {actions && actions.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {actions.map((a, i) => (
            <div key={i} style={{
              fontSize: 12, padding: '6px 10px', borderRadius: 8,
              background: a.success ? 'rgba(52, 199, 89, 0.12)' : 'rgba(255, 59, 48, 0.1)',
              color: a.success ? 'var(--text-secondary)' : 'var(--text-primary)',
              border: `1px solid ${a.success ? 'rgba(52, 199, 89, 0.25)' : 'rgba(255, 59, 48, 0.2)'}`,
            }}>
              {a.label}
            </div>
          ))}
        </div>
      )}
      <style>{`
        @keyframes collabAiBlink { 50% { opacity: 0; } }
        .collab-ai-markdown p { margin: 0 0 0.5em; }
        .collab-ai-markdown p:last-child { margin-bottom: 0; }
        .collab-ai-markdown ul, .collab-ai-markdown ol { margin: 0.25em 0 0.5em 1.2em; padding: 0; }
        .collab-ai-markdown code { font-size: 0.9em; background: var(--bg-tertiary); padding: 1px 4px; border-radius: 4px; }
      `}</style>
    </div>
  )
}

export default CollabChatAiContent

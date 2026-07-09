import { useEffect, useMemo, useRef, useState } from 'react'
import ReactDOM from 'react-dom'
import { Download, Eye, FileText, X } from 'lucide-react'
import { renderTravelPlanHtml, renderTravelPlanMarkdown } from '@trek/shared'
import type { TrekPlan } from '@trek/shared'
import { useTranslation } from '../../i18n'

interface TravelPlanHtmlPreviewProps {
  plan: TrekPlan
  compact?: boolean
}

function slugifyTitle(title: string): string {
  return title.replace(/[^\w\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || 'travel-plan'
}

function downloadText(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { URL.revokeObjectURL(url); a.remove() }, 100)
}

function useHtmlBlobUrl(html: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [html])
  return url
}

function TravelPlanPreviewModal({
  title,
  html,
  onClose,
}: {
  title: string
  html: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const blobUrl = useHtmlBlobUrl(html)

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-2 bg-black/70"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1000px] h-[95vh] bg-surface rounded-xl overflow-hidden flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-edge shrink-0">
          <span className="text-sm font-semibold text-content truncate flex-1 mr-2">
            {title}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => iframeRef.current?.contentWindow?.print()}
              className="text-xs px-2 py-1 rounded border border-edge flex items-center gap-1 text-muted hover:text-content"
            >
              <Download size={12} />
              {t('pdf.saveAsPdf')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-faint hover:text-content"
              aria-label={t('common.close')}
            >
              <X size={18} />
            </button>
          </div>
        </div>
        <iframe
          ref={iframeRef}
          title={title}
          src={blobUrl ?? undefined}
          className="flex-1 w-full border-none bg-white"
        />
      </div>
    </div>,
    document.body,
  )
}

export default function TravelPlanHtmlPreview({ plan, compact }: TravelPlanHtmlPreviewProps) {
  const { t } = useTranslation()
  const [modalOpen, setModalOpen] = useState(false)
  const html = useMemo(
    () => renderTravelPlanHtml(plan, compact ? { compact: true } : undefined),
    [plan, compact],
  )
  const fullHtml = useMemo(() => renderTravelPlanHtml(plan), [plan])
  const markdown = useMemo(() => renderTravelPlanMarkdown(plan), [plan])
  const slug = useMemo(() => slugifyTitle(plan.trip.title), [plan.trip.title])
  const blobUrl = useHtmlBlobUrl(html)

  const handleDownloadMd = () => {
    downloadText(markdown, `${slug}.md`, 'text/markdown;charset=utf-8')
  }

  return (
    <div className={`flex flex-col ${compact ? 'flex-1 min-h-[200px]' : 'min-h-[520px]'}`}>
      <div className="flex justify-end gap-2 mb-1 shrink-0">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="text-xs px-2 py-1 rounded border border-edge flex items-center gap-1"
        >
          <Eye size={12} />
          {t('travelPlan.preview.openPreview')}
        </button>
        <button
          type="button"
          onClick={handleDownloadMd}
          className="text-xs px-2 py-1 rounded border border-edge flex items-center gap-1"
        >
          <FileText size={12} />
          {t('travelPlan.preview.downloadMd')}
        </button>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="text-xs px-2 py-1 rounded border border-edge flex items-center gap-1"
        >
          <Download size={12} />
          {t('travelPlan.preview.downloadPdf')}
        </button>
      </div>
      <iframe
        title={plan.trip.title}
        src={blobUrl ?? undefined}
        className={`w-full border border-edge rounded-lg bg-white ${compact ? 'flex-1 min-h-0' : 'flex-1 min-h-[400px]'}`}
      />
      {modalOpen && (
        <TravelPlanPreviewModal
          title={t('travelPlan.preview.pdfModalTitle', { title: plan.trip.title })}
          html={fullHtml}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  )
}

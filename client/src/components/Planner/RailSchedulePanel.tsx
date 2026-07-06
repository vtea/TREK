import { useEffect, useRef, useState } from 'react'
import { Clock, Search, Train } from 'lucide-react'
import CustomTimePicker from '../shared/CustomTimePicker'
import { railApi } from '../../api/client'
import { useSettingsStore } from '../../store/settingsStore'
import { useToast } from '../shared/Toast'
import { useTranslation } from '../../i18n'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import type { Day } from '../../types'
import {
  buildTrainPayload,
  fmtTimeInTz,
  tzAt,
  type RailJourneyDto,
} from './transportScheduleUtils'

interface RailStation {
  id: string
  name: string
  lat: number
  lng: number
}

interface RailSchedulePanelProps {
  day: Day
  days: Day[]
  onAdd: (payload: Record<string, unknown>) => Promise<unknown>
}

type SearchMode = 'number' | 'route'

function StationPicker({ label, value, onPick, placeholder }: {
  label: string
  value: RailStation | null
  onPick: (s: RailStation | null) => void
  placeholder: string
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const [query, setQuery] = useState(value?.name || '')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState<RailStation[]>([])
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const stationReqIdRef = useRef(0)

  useEffect(() => { setQuery(value?.name || '') }, [value])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const q = query.trim()
    if (!open || q.length < 2 || (value && q === value.name)) return
    debounceRef.current = setTimeout(async () => {
      const reqId = ++stationReqIdRef.current
      setLoading(true)
      try {
        const d = await railApi.searchStations(q)
        if (reqId !== stationReqIdRef.current) return
        setResults(d.results || [])
      } catch (err: unknown) {
        if (reqId !== stationReqIdRef.current) return
        toast.error(getTranslatedApiErrorMessage(t, err, 'rail.searchError'))
        setResults([])
      } finally {
        if (reqId === stationReqIdRef.current) setLoading(false)
      }
    }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, open, value])

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>{label}</label>
      <input
        type="text"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); if (!e.target.value) onPick(null) }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className="bg-surface-card text-content"
        style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-primary)', fontSize: 'calc(13px * var(--fs-scale-body, 1))', fontFamily: 'inherit', boxSizing: 'border-box' }}
      />
      {open && (results.length > 0 || loading) && (
        <div className="bg-surface-card" style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, right: 0, marginTop: 4, borderRadius: 10, border: '1px solid var(--border-primary)', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', maxHeight: 220, overflowY: 'auto' }}>
          {loading && <div className="text-content-faint" style={{ padding: '10px 12px', fontSize: 'calc(12px * var(--fs-scale-body, 1))' }}>…</div>}
          {results.map(s => (
            <button
              key={s.id}
              type="button"
              onClick={() => { onPick(s); setQuery(s.name); setOpen(false) }}
              className="text-content"
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'calc(13px * var(--fs-scale-body, 1))' }}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function RailSchedulePanel({ day, days, onAdd }: RailSchedulePanelProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const is12h = useSettingsStore(s => s.settings.time_format) === '12h'
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768

  const [mode, setMode] = useState<SearchMode>('route')
  const [trainNumber, setTrainNumber] = useState('')
  const [fromStation, setFromStation] = useState<RailStation | null>(null)
  const [toStation, setToStation] = useState<RailStation | null>(null)
  const [lookupStation, setLookupStation] = useState<RailStation | null>(null)
  const [time, setTime] = useState('09:00')
  const [results, setResults] = useState<RailJourneyDto[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [addingIdx, setAddingIdx] = useState<number | null>(null)
  const searchAbortRef = useRef<AbortController | null>(null)
  const searchReqIdRef = useRef(0)

  useEffect(() => () => { searchAbortRef.current?.abort() }, [])

  useEffect(() => {
    setResults(null)
    searchAbortRef.current?.abort()
  }, [day.id])

  const segBtn = (active: boolean): React.CSSProperties => ({
    padding: isMobile ? '6px 5px' : '6px 11px',
    fontSize: isMobile ? 'calc(11px * var(--fs-scale-body, 1))' : 'calc(12px * var(--fs-scale-body, 1))',
    borderRadius: 7, fontWeight: 500, border: 0, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
    background: active ? 'var(--bg-card)' : 'transparent',
    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
    boxShadow: active ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
  })

  const search = async () => {
    if (!day.date) return
    searchAbortRef.current?.abort()
    const controller = new AbortController()
    searchAbortRef.current = controller
    const reqId = ++searchReqIdRef.current
    setLoading(true)
    setResults(null)
    try {
      const data = mode === 'number'
        ? await railApi.lookup(trainNumber.trim(), lookupStation?.id || '', day.date, time, controller.signal)
        : await railApi.journeys({
            from: fromStation?.id || '',
            to: toStation?.id || '',
            date: day.date,
            time,
          }, controller.signal)
      if (reqId !== searchReqIdRef.current) return
      setResults(data.results || [])
      if ((data.results || []).length === 0) {
        toast.info(t('rail.noResults'))
      }
    } catch (err: unknown) {
      if (reqId !== searchReqIdRef.current) return
      const name = err && typeof err === 'object' && 'name' in err ? (err as { name: string }).name : ''
      if (name !== 'AbortError' && name !== 'CanceledError') {
        toast.error(getTranslatedApiErrorMessage(t, err, 'rail.searchError'))
        setResults([])
      }
    } finally {
      if (reqId === searchReqIdRef.current) setLoading(false)
    }
  }

  const canSearch = mode === 'number'
    ? trainNumber.trim().length >= 2 && !!lookupStation
    : !!(fromStation && toStation)

  const addResult = async (result: RailJourneyDto, idx: number) => {
    setAddingIdx(idx)
    try {
      await onAdd(buildTrainPayload(result, day, days))
    } catch (err: unknown) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'common.unknownError'))
    } finally {
      setAddingIdx(null)
    }
  }

  const fmtDuration = (sec: number) => {
    if (!sec) return ''
    const m = Math.round(sec / 60)
    return t('transit.min', { count: m })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'var(--font-system)' }}>
      <p className="text-content-faint" style={{ fontSize: 'calc(12px * var(--fs-scale-caption, 1))', margin: 0, lineHeight: 1.45 }}>
        {t('rail.limitHint')}
      </p>

      <div className="bg-surface-secondary" style={{ display: 'flex', borderRadius: 9, padding: 3, gap: 2 }}>
        <button type="button" onClick={() => setMode('route')} style={segBtn(mode === 'route')}>{t('rail.modeRoute')}</button>
        <button type="button" onClick={() => setMode('number')} style={segBtn(mode === 'number')}>{t('rail.modeNumber')}</button>
      </div>

      {mode === 'number' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>
              {t('reservations.meta.trainNumber')}
            </label>
            <input
              type="text"
              value={trainNumber}
              onChange={e => setTrainNumber(e.target.value)}
              placeholder="ICE 1003"
              className="bg-surface-card text-content"
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-primary)', fontSize: 'calc(13px * var(--fs-scale-body, 1))', fontFamily: 'inherit', boxSizing: 'border-box' }}
            />
          </div>
          <StationPicker label={t('rail.station')} value={lookupStation} onPick={setLookupStation} placeholder={t('rail.searchStation')} />
          <div>
            <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('transit.depart')}</label>
            <CustomTimePicker value={time} onChange={setTime} />
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <StationPicker label={t('transit.from')} value={fromStation} onPick={setFromStation} placeholder={t('rail.searchStation')} />
          <StationPicker label={t('transit.to')} value={toStation} onPick={setToStation} placeholder={t('rail.searchStation')} />
          <div>
            <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('transit.depart')}</label>
            <CustomTimePicker value={time} onChange={setTime} />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={search}
        disabled={loading || !canSearch}
        className="bg-[var(--text-primary)] text-[var(--bg-primary)]"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px 16px', borderRadius: 10, border: 'none', fontSize: 'calc(13px * var(--fs-scale-body, 1))', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', opacity: loading || !canSearch ? 0.5 : 1 }}
      >
        <Search size={15} strokeWidth={2} />
        {loading ? t('rail.searching') : t('rail.search')}
      </button>

      {results && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {results.map((r, idx) => {
            const tzFrom = tzAt(r.from.lat, r.from.lng)
            const tzTo = tzAt(r.to.lat, r.to.lng)
            return (
              <div key={`${r.trainNumber}-${idx}`} className="bg-surface-card" style={{ border: '1px solid var(--border-primary)', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: '#16a34a18', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    <Train size={16} strokeWidth={1.8} color="#16a34a" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="text-content" style={{ fontWeight: 700, fontSize: 'calc(13.5px * var(--fs-scale-body, 1))' }}>
                      {r.trainNumber || t('reservations.type.train')} · {r.from.name} → {r.to.name}
                    </div>
                    <div className="text-content-muted" style={{ fontSize: 'calc(12px * var(--fs-scale-body, 1))', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Clock size={12} />
                      {fmtTimeInTz(r.departureTime, tzFrom, is12h)} → {fmtTimeInTz(r.arrivalTime, tzTo, is12h)}
                      {r.duration > 0 && <span>· {fmtDuration(r.duration)}</span>}
                      {r.transfers > 0 && <span>· {t('transit.transfers', { count: r.transfers })}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addResult(r, idx)}
                    disabled={addingIdx === idx}
                    className="bg-surface-secondary text-content"
                    style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', fontSize: 'calc(11.5px * var(--fs-scale-body, 1))', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, opacity: addingIdx === idx ? 0.6 : 1 }}
                  >
                    {addingIdx === idx ? t('transit.adding') : t('transit.addToDay')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {results && results.length === 0 && (
        <div className="text-content-faint" style={{ fontSize: 'calc(13px * var(--fs-scale-body, 1))', padding: '4px 2px' }}>
          {t('rail.noResults')}
        </div>
      )}
    </div>
  )
}

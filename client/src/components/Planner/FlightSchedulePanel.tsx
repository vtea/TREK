import { useState, useEffect, useRef } from 'react'
import { Clock, Plane, Search } from 'lucide-react'
import CustomTimePicker from '../shared/CustomTimePicker'
import AirportSelect, { type Airport } from './AirportSelect'
import { aviationApi } from '../../api/client'
import { useSettingsStore } from '../../store/settingsStore'
import { useToast } from '../shared/Toast'
import { useTranslation } from '../../i18n'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import type { Day } from '../../types'
import {
  buildFlightPayload,
  fmtTimeInTz,
  type AviationResultDto,
} from './transportScheduleUtils'

interface FlightSchedulePanelProps {
  day: Day
  days: Day[]
  onAdd: (payload: Record<string, unknown>) => Promise<unknown>
}

type SearchMode = 'number' | 'route'

export default function FlightSchedulePanel({ day, days, onAdd }: FlightSchedulePanelProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const is12h = useSettingsStore(s => s.settings.time_format) === '12h'
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768

  const [mode, setMode] = useState<SearchMode>('number')
  const [flightNumber, setFlightNumber] = useState('')
  const [fromAirport, setFromAirport] = useState<Airport | null>(null)
  const [toAirport, setToAirport] = useState<Airport | null>(null)
  const [time, setTime] = useState('09:00')
  const [results, setResults] = useState<AviationResultDto[] | null>(null)
  const [searchHint, setSearchHint] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [addingIdx, setAddingIdx] = useState<number | null>(null)
  const searchAbortRef = useRef<AbortController | null>(null)
  const searchReqIdRef = useRef(0)

  useEffect(() => () => { searchAbortRef.current?.abort() }, [])

  useEffect(() => {
    setResults(null)
    setSearchHint(null)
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
    setSearchHint(null)
    try {
      const data = mode === 'number'
        ? await aviationApi.lookup(flightNumber.trim(), day.date, controller.signal)
        : await aviationApi.search({
            from: fromAirport?.iata || '',
            to: toAirport?.iata || '',
            date: day.date,
            time,
          }, controller.signal)
      if (reqId !== searchReqIdRef.current) return
      setResults(data.results || [])
      if (data.hint) setSearchHint(data.hint)
      if ((data.results || []).length === 0) {
        toast.info(t(data.hint || 'aviation.noResults'))
      }
    } catch (err: unknown) {
      if (reqId !== searchReqIdRef.current) return
      const name = err && typeof err === 'object' && 'name' in err ? (err as { name: string }).name : ''
      if (name !== 'AbortError' && name !== 'CanceledError') {
        toast.error(getTranslatedApiErrorMessage(t, err, 'aviation.searchError'))
        setResults([])
      }
    } finally {
      if (reqId === searchReqIdRef.current) setLoading(false)
    }
  }

  const canSearch = mode === 'number'
    ? flightNumber.trim().length >= 2
    : !!(fromAirport && toAirport)

  const addResult = async (result: AviationResultDto, idx: number) => {
    setAddingIdx(idx)
    try {
      await onAdd(buildFlightPayload(result, day, days))
    } catch (err: unknown) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'common.unknownError'))
    } finally {
      setAddingIdx(null)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'var(--font-system)' }}>
      <p className="text-content-faint" style={{ fontSize: 'calc(12px * var(--fs-scale-caption, 1))', margin: 0, lineHeight: 1.45 }}>
        {t('aviation.limitHint')}
      </p>

      <div className="bg-surface-secondary" style={{ display: 'flex', borderRadius: 9, padding: 3, gap: 2 }}>
        <button type="button" onClick={() => setMode('number')} style={segBtn(mode === 'number')}>{t('aviation.modeNumber')}</button>
        <button type="button" onClick={() => setMode('route')} style={segBtn(mode === 'route')}>{t('aviation.modeRoute')}</button>
      </div>

      {mode === 'number' ? (
        <div>
          <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>
            {t('reservations.meta.flightNumber')}
          </label>
          <input
            type="text"
            value={flightNumber}
            onChange={e => setFlightNumber(e.target.value)}
            placeholder="LH 123"
            className="bg-surface-card text-content"
            style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-primary)', fontSize: 'calc(13px * var(--fs-scale-body, 1))', fontFamily: 'inherit', boxSizing: 'border-box' }}
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('transit.from')}</label>
            <AirportSelect value={fromAirport} onChange={setFromAirport} />
          </div>
          <div>
            <label className="text-content-muted" style={{ fontSize: 'calc(11px * var(--fs-scale-caption, 1))', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('transit.to')}</label>
            <AirportSelect value={toAirport} onChange={setToAirport} />
          </div>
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
        {loading ? t('aviation.searching') : t('aviation.search')}
      </button>

      {searchHint && !loading && (results?.length ?? 0) === 0 && (
        <p className="text-content-faint" style={{ fontSize: 'calc(12px * var(--fs-scale-caption, 1))', margin: 0 }}>
          {t(searchHint)}
        </p>
      )}

      {results && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {results.map((r, idx) => (
            <div key={`${r.callsign}-${idx}`} className="bg-surface-card" style={{ border: '1px solid var(--border-primary)', borderRadius: 12, padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: '#0ea5e918', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Plane size={16} strokeWidth={1.8} color="#0ea5e9" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="text-content" style={{ fontWeight: 700, fontSize: 'calc(13.5px * var(--fs-scale-body, 1))' }}>
                    {r.flightNumber} · {r.from.iata} → {r.to.iata}
                  </div>
                  <div className="text-content-muted" style={{ fontSize: 'calc(12px * var(--fs-scale-body, 1))', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Clock size={12} />
                    {fmtTimeInTz(r.departureTime, r.from.tz, is12h)} → {fmtTimeInTz(r.arrivalTime, r.to.tz, is12h)}
                  </div>
                  {r.confidence === 'route_only' && (
                    <div style={{ marginTop: 6, fontSize: 'calc(11px * var(--fs-scale-caption, 1))', color: '#b45309' }}>
                      {t('aviation.routeOnly')}
                    </div>
                  )}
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
          ))}
        </div>
      )}

      {results && results.length === 0 && (
        <div className="text-content-faint" style={{ fontSize: 'calc(13px * var(--fs-scale-body, 1))', padding: '4px 2px' }}>
          {t('aviation.noResults')}
        </div>
      )}
    </div>
  )
}

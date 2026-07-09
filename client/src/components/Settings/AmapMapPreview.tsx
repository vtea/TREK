import { useEffect, useRef } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import { wgs84ToGcj02 } from '@trek/shared'
import { applyAmapStyle, normalizeAmapStyle } from '../Map/amapStyles'
import { useTranslation } from '../../i18n'

interface Props {
  amapWebKey?: string
  amapSecurityCode?: string
  style?: string
  lat: number
  lng: number
  zoom: number
  onClick?: (latlng: { lat: number; lng: number }) => void
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AMapNS = any

export default function AmapMapPreview({
  amapWebKey = '',
  amapSecurityCode = '',
  style = 'normal',
  lat,
  lng,
  zoom,
  onClick,
}: Props) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapNS>(null)
  const amapNSRef = useRef<AMapNS>(null)
  const mountGenRef = useRef(0)
  const onClickRef = useRef(onClick)
  onClickRef.current = onClick
  const styleRef = useRef(normalizeAmapStyle(style))
  styleRef.current = normalizeAmapStyle(style)
  const latRef = useRef(lat)
  const lngRef = useRef(lng)
  const zoomRef = useRef(zoom)
  latRef.current = lat
  lngRef.current = lng
  zoomRef.current = zoom

  useEffect(() => {
    if (!containerRef.current || !amapWebKey) return
    let cancelled = false
    const gen = ++mountGenRef.current

    if (amapSecurityCode) {
      (window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
        securityJsCode: amapSecurityCode,
      }
    }

    // Defer past StrictMode mount→cleanup→remount so AMap SDK internal control
    // timers from a discarded first map never fire on a destroyed instance.
    const initTimer = window.setTimeout(() => {
      if (cancelled || gen !== mountGenRef.current || !containerRef.current) return
      AMapLoader.load({
        key: amapWebKey,
        version: '2.0',
      })
        .then((AMap: AMapNS) => {
          if (cancelled || gen !== mountGenRef.current || !containerRef.current) return
          try {
            amapNSRef.current = AMap
            const gcj = wgs84ToGcj02(latRef.current, lngRef.current)
            const map = new AMap.Map(containerRef.current, {
              zoom: zoomRef.current,
              center: [gcj.lng, gcj.lat],
              viewMode: '2D',
              resizeEnable: true,
            })
            mapRef.current = map
            map.on('complete', () => {
              if (gen !== mountGenRef.current || mapRef.current !== map) return
              try { applyAmapStyle(map, AMap, styleRef.current) } catch { /* map gone */ }
            })
            map.on('click', (e: { lnglat: { lat: number; lng: number } }) => {
              onClickRef.current?.({ lat: e.lnglat.lat, lng: e.lnglat.lng })
            })
          } catch { /* StrictMode remount race */ }
        })
        .catch(err => console.error('[AmapMapPreview] Failed to load:', err))
    }, 0)

    return () => {
      cancelled = true
      window.clearTimeout(initTimer)
      try { mapRef.current?.destroy?.() } catch { /* noop */ }
      mapRef.current = null
      amapNSRef.current = null
      if (containerRef.current) containerRef.current.innerHTML = ''
    }
  }, [amapWebKey, amapSecurityCode])

  useEffect(() => {
    if (!mapRef.current || !amapNSRef.current) return
    applyAmapStyle(mapRef.current, amapNSRef.current, styleRef.current)
  }, [style])

  useEffect(() => {
    if (!mapRef.current) return
    const gcj = wgs84ToGcj02(lat, lng)
    try {
      mapRef.current.setZoomAndCenter?.(zoom, [gcj.lng, gcj.lat])
        ?? mapRef.current.setCenter?.([gcj.lng, gcj.lat])
    } catch { /* map not ready */ }
  }, [lat, lng, zoom])

  if (!amapWebKey) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-center">
        {t('settings.amapPreviewKeyRequired')}
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {!amapSecurityCode && (
        <div className="absolute top-2 left-2 right-2 z-10 rounded-md bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-800 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-200">
          {t('settings.amapSecurityRecommended')}
        </div>
      )}
      <div
        ref={containerRef}
        style={{ width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }}
      />
    </div>
  )
}

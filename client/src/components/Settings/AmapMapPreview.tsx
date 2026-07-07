import { useEffect, useRef } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import { wgs84ToGcj02 } from '@trek/shared'

interface Props {
  amapWebKey?: string
  amapSecurityCode?: string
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
  lat,
  lng,
  zoom,
  onClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapNS>(null)
  const onClickRef = useRef(onClick)
  onClickRef.current = onClick

  useEffect(() => {
    if (!containerRef.current || !amapWebKey) return
    let cancelled = false

    if (amapSecurityCode) {
      (window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
        securityJsCode: amapSecurityCode,
      }
    }

    AMapLoader.load({
      key: amapWebKey,
      version: '2.0',
      plugins: ['AMap.Scale'],
    })
      .then((AMap: AMapNS) => {
        if (cancelled || !containerRef.current) return
        const gcj = wgs84ToGcj02(lat, lng)
        const map = new AMap.Map(containerRef.current, {
          zoom,
          center: [gcj.lng, gcj.lat],
          viewMode: '2D',
        })
        mapRef.current = map
        map.on('click', (e: { lnglat: { lat: number; lng: number } }) => {
          onClickRef.current?.({ lat: e.lnglat.lat, lng: e.lnglat.lng })
        })
      })
      .catch(err => console.error('[AmapMapPreview] Failed to load:', err))

    return () => {
      cancelled = true
      mapRef.current?.destroy?.()
      mapRef.current = null
    }
  }, [amapWebKey, amapSecurityCode, lat, lng, zoom])

  if (!amapWebKey) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-center">
        Configure an Amap Web Key to preview
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {!amapSecurityCode && (
        <div className="absolute top-2 left-2 right-2 z-10 rounded-md bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-800 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-200">
          Amap security key recommended for JS API 2.0
        </div>
      )}
      <div
        ref={containerRef}
        style={{ width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }}
      />
    </div>
  )
}

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { getIntlLanguage, useTranslation } from '../../i18n'
import { useSettingsStore } from '../../store/settingsStore'
import apiClient, { mapsApi } from '../../api/client'
import type { GeoJsonFeatureCollection } from '../../types'
import { A2_TO_A3, type AtlasData, type CountryDetail, type BucketItem } from './atlasModel'
import { continentForCountry } from '@trek/shared'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasConfirmAction, AtlasMapProps, AtlasSearchResult, VisitedRegionEntry } from './atlasMapTypes'
import { mergeAtlasSearchResults } from './atlasSearchMerge'
import { ATLAS_CITY_ZOOM, countryA2FromBrowserLocale, resolveCountryA2FromCoords } from './atlasMapLayers'
import { getCurrentPositionOnce } from '../../hooks/useGeolocation'

function useCountryNames(language: string): (code: string) => string {
  const [resolver, setResolver] = useState<(code: string) => string>(() => (code: string) => code)
  useEffect(() => {
    try {
      const dn = new Intl.DisplayNames([getIntlLanguage(language)], { type: 'region' })
      setResolver(() => (code: string) => { try { return dn.of(code) || code } catch { return code } })
    } catch { /* */ }
  }, [language])
  return resolver
}

/**
 * Atlas page logic — data loading, mark/unmark flows, bucket list, country search.
 * Map rendering is delegated to AtlasMapAuto (Leaflet / GL / Amap).
 */
export function useAtlas() {
  const { t, language } = useTranslation()
  const { settings } = useSettingsStore()
  const navigate = useNavigate()
  const resolveName = useCountryNames(language)
  const dm = settings.dark_mode
  const dark = dm === true || dm === 'dark' || (dm === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const atlasMapRef = useRef<AtlasMapHandle>(null)
  const glareRef = useRef<HTMLDivElement>(null)
  const borderGlareRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const regionTooltipRef = useRef<HTMLDivElement>(null)
  const [regionGeoCache, setRegionGeoCache] = useState<Record<string, GeoJsonFeatureCollection>>({})

  const handlePanelMouseMove = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (!panelRef.current || !glareRef.current || !borderGlareRef.current) return
    const rect = panelRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    glareRef.current.style.background = `radial-gradient(circle 300px at ${x}px ${y}px, ${dark ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.25)'} 0%, transparent 70%)`
    glareRef.current.style.opacity = '1'
    borderGlareRef.current.style.opacity = '1'
    borderGlareRef.current.style.maskImage = `radial-gradient(circle 150px at ${x}px ${y}px, black 0%, transparent 100%)`
    borderGlareRef.current.style.webkitMaskImage = `radial-gradient(circle 150px at ${x}px ${y}px, black 0%, transparent 100%)`
  }
  const handlePanelMouseLeave = () => {
    if (glareRef.current) glareRef.current.style.opacity = '0'
    if (borderGlareRef.current) borderGlareRef.current.style.opacity = '0'
  }

  const [data, setData] = useState<AtlasData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null)
  const [countryDetail, setCountryDetail] = useState<CountryDetail | null>(null)
  const [geoData, setGeoData] = useState<GeoJsonFeatureCollection | null>(null)
  const [visitedRegions, setVisitedRegions] = useState<Record<string, VisitedRegionEntry[]>>({})
  const [regionGeoLoaded, setRegionGeoLoaded] = useState(0)
  const loadCountryDetailRef = useRef<(code: string) => void>(() => {})
  const [confirmAction, setConfirmAction] = useState<AtlasConfirmAction | null>(null)
  const [bucketMonth, setBucketMonth] = useState(0)
  const [bucketYear, setBucketYear] = useState(0)
  const [fitCountryCode, setFitCountryCode] = useState<string | null>(null)
  const [fitViewTarget, setFitViewTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null)

  const [bucketList, setBucketList] = useState<BucketItem[]>([])
  const [showBucketAdd, setShowBucketAdd] = useState(false)
  const [bucketForm, setBucketForm] = useState({ name: '', notes: '', lat: '', lng: '', target_date: '' })
  const [bucketSearch, setBucketSearch] = useState('')
  const [bucketSearchResults, setBucketSearchResults] = useState<any[]>([])
  const [bucketSearching, setBucketSearching] = useState(false)
  const [bucketPoiMonth, setBucketPoiMonth] = useState(0)
  const [bucketPoiYear, setBucketPoiYear] = useState(0)
  const [bucketTab, setBucketTab] = useState<'stats' | 'bucket'>('stats')

  const [atlas_country_search, set_atlas_country_search] = useState('')
  const [atlas_country_results, set_atlas_country_results] = useState<AtlasSearchResult[]>([])
  const [atlas_country_open, set_atlas_country_open] = useState(false)
  const [atlas_search_loading, set_atlas_search_loading] = useState(false)
  const [atlas_remote_places, set_atlas_remote_places] = useState<Array<{ name?: string; address?: string; lat?: number | null; lng?: number | null }>>([])
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchAbortRef = useRef<AbortController | null>(null)

  const atlas_country_options = useMemo(() => {
    if (!geoData) return []
    const a3ToA2 = new Map<string, string>()
    for (const [a2Key, a3Val] of Object.entries(A2_TO_A3)) a3ToA2.set(a3Val, a2Key)

    const opts: { code: string; label: string }[] = []
    const seen = new Set<string>()
    for (const f of (geoData as any).features || []) {
      const rawA2 = f?.properties?.ISO_A2
      let resolvedA2: string | null = (typeof rawA2 === 'string' && rawA2.length === 2 && rawA2 !== '-99') ? rawA2 : null
      if (!resolvedA2) {
        const a3 = f?.properties?.ADM0_A3 || f?.properties?.ISO_A3 || f?.properties?.['ISO3166-1-Alpha-3'] || null
        if (a3 && a3 !== '-99') resolvedA2 = a3ToA2.get(a3) ?? null
      }
      if (!resolvedA2 || seen.has(resolvedA2)) continue
      seen.add(resolvedA2)
      const label = String(resolveName(resolvedA2) || f?.properties?.NAME || f?.properties?.ADMIN || resolvedA2)
      opts.push({ code: resolvedA2, label })
    }
    opts.sort((a, b) => a.label.localeCompare(b.label))
    return opts
  }, [geoData, resolveName])

  const updateAtlasSearchResults = useCallback((query: string, remotePlaces: typeof atlas_remote_places) => {
    const merged = mergeAtlasSearchResults(query, atlas_country_options, remotePlaces)
    set_atlas_country_results(merged)
    set_atlas_country_open(merged.length > 0)
  }, [atlas_country_options])

  const handleAtlasSearchChange = useCallback((raw: string) => {
    set_atlas_country_search(raw)
    const q = raw.trim()
    if (!q) {
      set_atlas_remote_places([])
      set_atlas_country_results([])
      set_atlas_country_open(false)
      set_atlas_search_loading(false)
      searchAbortRef.current?.abort()
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
      return
    }
    updateAtlasSearchResults(q, [])
  }, [updateAtlasSearchResults])

  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    const q = atlas_country_search.trim()
    if (q.length < 2) {
      set_atlas_remote_places([])
      set_atlas_search_loading(false)
      searchAbortRef.current?.abort()
      updateAtlasSearchResults(q, [])
      return
    }
    searchDebounceRef.current = setTimeout(async () => {
      searchAbortRef.current?.abort()
      const controller = new AbortController()
      searchAbortRef.current = controller
      set_atlas_search_loading(true)
      try {
        const result = await mapsApi.search(q, language, controller.signal)
        if (controller.signal.aborted) return
        const places = result.places || []
        set_atlas_remote_places(places)
        updateAtlasSearchResults(q, places)
      } catch (err: unknown) {
        if (err instanceof Error && (err.name === 'AbortError' || err.name === 'CanceledError')) return
        set_atlas_remote_places([])
        updateAtlasSearchResults(q, [])
      } finally {
        if (!controller.signal.aborted) set_atlas_search_loading(false)
      }
    }, 300)
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [atlas_country_search, language, updateAtlasSearchResults])

  useEffect(() => () => {
    searchAbortRef.current?.abort()
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
  }, [])

  useEffect(() => {
    Promise.all([
      apiClient.get('/addons/atlas/stats'),
      apiClient.get('/addons/atlas/bucket-list'),
    ]).then(([statsRes, bucketRes]) => {
      setData(statsRes.data)
      setBucketList(bucketRes.data.items || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    apiClient.get('/addons/atlas/countries/geo', { timeout: 30000 })
      .then(res => {
        const geo = res.data
        for (const f of geo.features) {
          const a2 = f.properties?.ISO_A2
          const a3 = f.properties?.ADM0_A3 || f.properties?.ISO_A3
          if (a2 && a3 && a2.length === 2 && a2 !== '-99' && a3 !== '-99' && !A2_TO_A3[a2]) {
            A2_TO_A3[a2] = a3
          }
        }
        setGeoData(geo)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    apiClient.get(`/addons/atlas/regions?_t=${Date.now()}`)
      .then(r => setVisitedRegions(r.data?.regions || {}))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!geoData || !data) return
    let cancelled = false

    ;(async () => {
      const pos = await getCurrentPositionOnce()
      let code: string | null = null
      if (pos) code = resolveCountryA2FromCoords(pos.lat, pos.lng, geoData)
      if (!code) code = countryA2FromBrowserLocale(geoData)
      if (!code || cancelled) return
      setFitCountryCode(code)
    })()

    return () => { cancelled = true }
  }, [geoData, data])

  const loadRegionsForViewport = useCallback((): void => {
    const visibleCodes = atlasMapRef.current?.getVisibleCountryCodes() ?? []
    const toLoad = visibleCodes.filter(c => !regionGeoCache[c])
    if (!toLoad.length) return
    apiClient.get(`/addons/atlas/regions/geo?countries=${toLoad.join(',')}`)
      .then(geoRes => {
        const geo = geoRes.data
        if (!geo?.features) return
        setRegionGeoCache(prev => {
          const next = { ...prev }
          let added = false
          for (const c of toLoad) {
            if (next[c]) continue
            const features = geo.features.filter((f: any) => f.properties?.iso_a2?.toUpperCase() === c)
            if (features.length > 0) { next[c] = { type: 'FeatureCollection', features }; added = true }
          }
          return added ? next : prev
        })
        setRegionGeoLoaded(v => v + 1)
      })
      .catch(() => {})
  }, [regionGeoCache])

  const handleMarkCountry = useCallback((code: string, name: string): void => {
    setConfirmAction({ type: 'choose', code, name })
  }, [])

  const handleUnmarkCountry = useCallback((code: string): void => {
    setConfirmAction({ type: 'unmark', code, name: resolveName(code) })
  }, [resolveName])

  const handleRegionConfirm = useCallback((action: AtlasConfirmAction) => {
    setConfirmAction(action)
  }, [])

  const onFitCountryDone = useCallback(() => setFitCountryCode(null), [])
  const onFitViewDone = useCallback(() => setFitViewTarget(null), [])

  const select_country_from_search = (country_code: string): void => {
    const country_label = resolveName(country_code)
    set_atlas_country_search(country_label)
    set_atlas_country_open(false)
    set_atlas_country_results([])
    setFitCountryCode(country_code)

    const visited = data?.countries.find(c => c.code === country_code)
    if (visited) {
      if (visited.placeCount === 0 && visited.tripCount === 0) {
        handleUnmarkCountry(country_code)
      } else {
        loadCountryDetailRef.current(country_code)
      }
      return
    }
    setConfirmAction({ type: 'choose', code: country_code, name: country_label })
  }

  const select_from_search = (result: AtlasSearchResult): void => {
    if (result.kind === 'country') {
      select_country_from_search(result.code)
      return
    }
    set_atlas_country_search(result.name)
    set_atlas_country_open(false)
    set_atlas_country_results([])
    setFitViewTarget({ lat: result.lat, lng: result.lng, zoom: ATLAS_CITY_ZOOM })
    setConfirmAction({
      type: 'choose-city',
      code: '',
      name: result.name,
      lat: result.lat,
      lng: result.lng,
      address: result.address,
    })
  }

  const executeConfirmAction = async (): Promise<void> => {
    if (!confirmAction) return
    const { type, code } = confirmAction
    setConfirmAction(null)

    if (type === 'mark') {
      apiClient.post(`/addons/atlas/country/${code}/mark`).catch(() => {})
      setData(prev => {
        if (!prev || prev.countries.find(c => c.code === code)) return prev
        const cont = continentForCountry(code)
        return {
          ...prev,
          countries: [...prev.countries, { code, placeCount: 0, tripCount: 0, firstVisit: null, lastVisit: null }],
          stats: { ...prev.stats, totalCountries: prev.stats.totalCountries + 1 },
          continents: { ...prev.continents, [cont]: (prev.continents?.[cont] || 0) + 1 },
        }
      })
    } else if (type === 'unmark') {
      apiClient.delete(`/addons/atlas/country/${code}/mark`).catch(() => {})
      setSelectedCountry(null)
      setCountryDetail(null)
      setData(prev => {
        if (!prev) return prev
        const c = prev.countries.find(c => c.code === code)
        if (!c || c.placeCount > 0 || c.tripCount > 0) return prev
        const cont = continentForCountry(code)
        return {
          ...prev,
          countries: prev.countries.filter(c => c.code !== code),
          stats: { ...prev.stats, totalCountries: Math.max(0, prev.stats.totalCountries - 1) },
          continents: { ...prev.continents, [cont]: Math.max(0, (prev.continents?.[cont] || 0) - 1) },
        }
      })
      setVisitedRegions(prev => {
        if (!prev[code]) return prev
        const next = { ...prev }
        delete next[code]
        return next
      })
    }
  }

  const handleAddBucketItem = async (): Promise<void> => {
    if (!bucketForm.name.trim()) return
    try {
      const payload: Record<string, unknown> = { name: bucketForm.name.trim() }
      if (bucketForm.notes.trim()) payload.notes = bucketForm.notes.trim()
      if (bucketForm.lat && bucketForm.lng) { payload.lat = parseFloat(bucketForm.lat); payload.lng = parseFloat(bucketForm.lng) }
      const targetDate = bucketForm.target_date || (bucketPoiMonth > 0 && bucketPoiYear > 0 ? `${bucketPoiYear}-${String(bucketPoiMonth).padStart(2, '0')}` : null)
      if (targetDate) payload.target_date = targetDate
      const r = await apiClient.post('/addons/atlas/bucket-list', payload)
      setBucketList(prev => [r.data.item, ...prev])
      setBucketForm({ name: '', notes: '', lat: '', lng: '', target_date: '' })
      setBucketSearch(''); setBucketSearchResults([]); setBucketPoiMonth(0); setBucketPoiYear(0)
      setShowBucketAdd(false)
    } catch { /* */ }
  }

  const handleDeleteBucketItem = async (id: number): Promise<void> => {
    try {
      await apiClient.delete(`/addons/atlas/bucket-list/${id}`)
      setBucketList(prev => prev.filter(i => i.id !== id))
    } catch { /* */ }
  }

  const handleBucketPoiSearch = async () => {
    if (!bucketSearch.trim()) return
    setBucketSearching(true)
    try {
      const result = await mapsApi.search(bucketSearch, language)
      setBucketSearchResults(result.places || [])
    } catch (err) { console.error('Bucket-list place search failed:', err) } finally { setBucketSearching(false) }
  }

  const handleSelectBucketPoi = (result: any) => {
    const targetDate = bucketPoiMonth > 0 && bucketPoiYear > 0 ? `${bucketPoiYear}-${String(bucketPoiMonth).padStart(2, '0')}` : null
    setBucketForm({
      name: result.name || bucketSearch,
      notes: '',
      lat: String(result.lat || ''),
      lng: String(result.lng || ''),
      target_date: targetDate || '',
    })
    setBucketSearchResults([])
    setBucketSearch('')
  }

  const loadCountryDetail = async (code: string): Promise<void> => {
    setSelectedCountry(code)
    try {
      const r = await apiClient.get(`/addons/atlas/country/${code}`)
      setCountryDetail(r.data)
    } catch { /* */ }
  }
  loadCountryDetailRef.current = loadCountryDetail

  const stats = data?.stats || { totalTrips: 0, totalPlaces: 0, totalCountries: 0, totalDays: 0 }
  const countries = data?.countries || []

  const atlasMapProps: AtlasMapProps = {
    dark,
    geoData,
    data,
    visitedRegions,
    regionGeoCache,
    regionGeoLoaded,
    bucketList,
    regionTooltipRef,
    onMarkCountry: handleMarkCountry,
    onUnmarkCountry: handleUnmarkCountry,
    onRegionConfirm: handleRegionConfirm,
    onCountryDetail: loadCountryDetail,
    onLoadRegionsForViewport: loadRegionsForViewport,
    resolveName,
    language,
    t,
    fitCountryCode,
    onFitCountryDone,
    fitViewTarget,
    onFitViewDone,
  }

  return {
    t, language, navigate, resolveName, dark, loading,
    atlasMapRef, atlasMapProps, regionTooltipRef, panelRef, glareRef, borderGlareRef,
    handlePanelMouseMove, handlePanelMouseLeave,
    data, setData, stats, countries, selectedCountry, countryDetail,
    loadCountryDetail, handleUnmarkCountry, select_country_from_search, select_from_search,
    visitedRegions, setVisitedRegions,
    atlas_country_search, set_atlas_country_search, handleAtlasSearchChange,
    atlas_country_results, set_atlas_country_results,
    atlas_country_open, set_atlas_country_open, atlas_country_options, atlas_search_loading,
    confirmAction, setConfirmAction, executeConfirmAction,
    bucketMonth, setBucketMonth, bucketYear, setBucketYear,
    bucketList, setBucketList, bucketTab, setBucketTab,
    showBucketAdd, setShowBucketAdd, bucketForm, setBucketForm,
    handleAddBucketItem, handleDeleteBucketItem, handleBucketPoiSearch, handleSelectBucketPoi,
    bucketSearchResults, setBucketSearchResults,
    bucketPoiMonth, setBucketPoiMonth, bucketPoiYear, setBucketPoiYear,
    bucketSearching, bucketSearch, setBucketSearch,
  }
}

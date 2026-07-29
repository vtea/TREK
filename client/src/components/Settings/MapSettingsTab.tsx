import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Map, Save, Layers, Box, ChevronDown, Check, Globe2, Eye, EyeOff } from 'lucide-react'
import { MASKED_SETTING_VALUE } from '@trek/shared'
import { useTranslation } from '../../i18n'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import { useSettingsStore } from '../../store/settingsStore'
import { useToast } from '../shared/Toast'
import CustomSelect from '../shared/CustomSelect'
import { MapView } from '../Map/MapView'
import GlMapPreview from './MapboxPreview'
import AmapMapPreview from './AmapMapPreview'
import Section from './Section'
import ToggleSwitch from './ToggleSwitch'
import type { Place } from '../../types'
import {
  MAPBOX_DEFAULT_STYLE,
  defaultStyleForProvider,
  getStylePresets,
  isOpenFreeMapStyle,
  normalizeStyleForProvider,
  type GlMapProvider,
} from '../Map/glProviders'
import { AMAP_STYLE_PRESETS, normalizeAmapStyle } from '../Map/amapStyles'

interface MapPreset {
  name: string
  url: string
}

const MAP_PRESETS: MapPreset[] = [
  { name: 'OpenStreetMap', url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' },
  { name: 'OpenStreetMap DE', url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png' },
  { name: 'CartoDB Light', url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png' },
  { name: 'CartoDB Dark', url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' },
  { name: 'Stadia Smooth', url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png' },
]

// Tag → chip color mapping. Keeps the dropdown readable at a glance so a
// user scanning the list can spot 3D / Satellite / Apple-like styles.
const TAG_STYLES: Record<string, string> = {
  '3D': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  '2D': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'Satellite': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  'Apple-like': 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  'Modern': 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  'Dark': 'bg-zinc-800 text-zinc-100 dark:bg-zinc-900 dark:text-zinc-300',
  'Minimal': 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  'Hillshading': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Terrain': 'bg-lime-100 text-lime-800 dark:bg-lime-900/40 dark:text-lime-300',
  'Realistic': 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
  'Navigation': 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  'Classic': 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  'Hybrid': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  'No labels': 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  'OpenFreeMap': 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
}

function TagChip({ tag }: { tag: string }) {
  const cls = TAG_STYLES[tag] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  return (
    <span className={`text-[9px] font-semibold tracking-wide uppercase px-1.5 py-[3px] rounded leading-none ${cls}`}>
      {tag}
    </span>
  )
}

function StyleDropdown({ value, provider, onChange }: { value: string; provider: GlMapProvider; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const presets = getStylePresets(provider)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const selected = presets.find(p => p.url === value)
  const placeholder = provider === 'maplibre-gl'
    ? t('settings.mapOpenFreeMapStylePlaceholder')
    : t('settings.mapStylePlaceholder')

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-900 hover:border-slate-400 focus:ring-2 focus:ring-slate-400 focus:border-transparent"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-slate-900 dark:text-white truncate">
            {selected ? selected.name : placeholder}
          </span>
          {selected && (
            <span className="flex items-center gap-1 flex-shrink-0">
              {(selected.tags || []).map(t => <TagChip key={t} tag={t} />)}
            </span>
          )}
        </span>
        <ChevronDown size={14} className="flex-shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1">
          {presets.map(preset => {
            const isActive = preset.url === value
            return (
              <button
                key={preset.url}
                type="button"
                onClick={() => { onChange(preset.url); setOpen(false) }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${isActive ? 'bg-slate-50 dark:bg-slate-800' : ''}`}
              >
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-slate-900 dark:text-white font-medium">{preset.name}</span>
                  {(preset.tags || []).map(t => <TagChip key={t} tag={t} />)}
                </span>
                {isActive && <Check size={14} className="flex-shrink-0 text-slate-900 dark:text-white" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function AmapStyleDropdown({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const selected = AMAP_STYLE_PRESETS.find(p => p.id === value)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-900 hover:border-slate-400 focus:ring-2 focus:ring-slate-400 focus:border-transparent"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-slate-900 dark:text-white truncate">
            {selected ? t(selected.nameKey) : t('settings.amapStylePlaceholder')}
          </span>
          {selected && (
            <span className="flex items-center gap-1 flex-shrink-0">
              {(selected.tags || []).map(tag => <TagChip key={tag} tag={tag} />)}
            </span>
          )}
        </span>
        <ChevronDown size={14} className="flex-shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-80 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1">
          {AMAP_STYLE_PRESETS.map(preset => {
            const isActive = preset.id === value
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => { onChange(preset.id); setOpen(false) }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${isActive ? 'bg-slate-50 dark:bg-slate-800' : ''}`}
              >
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-slate-900 dark:text-white font-medium">{t(preset.nameKey)}</span>
                  {(preset.tags || []).map(tag => <TagChip key={tag} tag={tag} />)}
                </span>
                {isActive && <Check size={14} className="flex-shrink-0 text-slate-900 dark:text-white" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

type Provider = 'leaflet' | GlMapProvider | 'amap'

function normalizeProvider(value: unknown): Provider {
  if (value === 'leaflet' || value === 'mapbox-gl' || value === 'maplibre-gl' || value === 'amap') return value
  return 'leaflet'
}

function styleForProvider(provider: Provider, style?: string | null): string {
  if (provider === 'leaflet' || provider === 'amap') return style || MAPBOX_DEFAULT_STYLE
  if (provider === 'mapbox-gl' && isOpenFreeMapStyle(style)) return MAPBOX_DEFAULT_STYLE
  return normalizeStyleForProvider(provider, style)
}

// Each GL provider has its own style slot, so toggling providers never clobbers the
// other one's style. Leaflet/Mapbox use mapbox_style; MapLibre uses maplibre_style.
function slotStyle(provider: Provider, s: { mapbox_style?: string; maplibre_style?: string }): string | undefined {
  return provider === 'maplibre-gl' ? s.maplibre_style : s.mapbox_style
}

/** Settings API returns a mask when a secret is set; keep the input empty and track isSet. */
function readMaskedSecret(raw: string | undefined): { value: string; isSet: boolean } {
  if (raw === MASKED_SETTING_VALUE) return { value: '', isSet: true }
  return { value: raw || '', isSet: false }
}

type MapSecretKey = 'mapbox_access_token' | 'amap_web_key' | 'amap_security_code'

/**
 * Somewhere recognisable for the style preview to render. A city shows off label density,
 * 3D buildings and satellite texture in a way open ocean cannot — it is not a user setting,
/**
 * Map settings: provider, tiles, GL/Amap keys, and default map center.
 */

export default function MapSettingsTab(): React.ReactElement {
  const { settings, mapCredentials, updateSettings, updateSetting, loadSettings } = useSettingsStore()
  const { t } = useTranslation()
  const toast = useToast()
  const initialProvider = normalizeProvider(settings.map_provider)
  const [saving, setSaving] = useState(false)
  const [provider, setProvider] = useState<Provider>(initialProvider)
  const [mapTileUrl, setMapTileUrl] = useState<string>(settings.map_tile_url || '')
  const [mapboxToken, setMapboxToken] = useState<string>(() => readMaskedSecret(settings.mapbox_access_token).value)
  const [mapboxTokenIsSet, setMapboxTokenIsSet] = useState(() => readMaskedSecret(settings.mapbox_access_token).isSet)
  const [mapboxStyle, setMapboxStyle] = useState<string>(styleForProvider(initialProvider, slotStyle(initialProvider, settings)))
  const [mapbox3d, setMapbox3d] = useState<boolean>(settings.mapbox_3d_enabled !== false)
  const [mapboxQuality, setMapboxQuality] = useState<boolean>(settings.mapbox_quality_mode === true)
  const [defaultLat, setDefaultLat] = useState<number | string>(settings.default_lat || 48.8566)
  const [defaultLng, setDefaultLng] = useState<number | string>(settings.default_lng || 2.3522)
  const [defaultZoom, setDefaultZoom] = useState<number | string>(settings.default_zoom || 10)
  const [geoProvider, setGeoProvider] = useState<'auto' | 'google' | 'osm' | 'amap'>(
    (settings.geo_provider as 'auto' | 'google' | 'osm' | 'amap') || 'auto',
  )
  const [amapWebKey, setAmapWebKey] = useState<string>(() => readMaskedSecret(settings.amap_web_key).value)
  const [amapWebKeyIsSet, setAmapWebKeyIsSet] = useState(() => readMaskedSecret(settings.amap_web_key).isSet)
  const [amapSecurityCode, setAmapSecurityCode] = useState<string>(() => readMaskedSecret(settings.amap_security_code).value)
  const [amapSecurityCodeIsSet, setAmapSecurityCodeIsSet] = useState(() => readMaskedSecret(settings.amap_security_code).isSet)
  const [amapStyle, setAmapStyle] = useState<string>(normalizeAmapStyle(settings.amap_style))
  const [showAmapWebKey, setShowAmapWebKey] = useState(false)
  const [showAmapSecurityCode, setShowAmapSecurityCode] = useState(false)
  const [showMapboxToken, setShowMapboxToken] = useState(false)
  const [clearingKey, setClearingKey] = useState<MapSecretKey | null>(null)

  useEffect(() => {
    const nextProvider = normalizeProvider(settings.map_provider)
    setProvider(nextProvider)
    setMapTileUrl(settings.map_tile_url || '')
    const mb = readMaskedSecret(settings.mapbox_access_token)
    setMapboxToken(mb.value)
    setMapboxTokenIsSet(mb.isSet)
    setMapboxStyle(styleForProvider(nextProvider, slotStyle(nextProvider, settings)))
    setMapbox3d(settings.mapbox_3d_enabled !== false)
    setMapboxQuality(settings.mapbox_quality_mode === true)
    setDefaultLat(settings.default_lat || 48.8566)
    setDefaultLng(settings.default_lng || 2.3522)
    setDefaultZoom(settings.default_zoom || 10)
    setGeoProvider((settings.geo_provider as 'auto' | 'google' | 'osm' | 'amap') || 'auto')
    const aw = readMaskedSecret(settings.amap_web_key)
    setAmapWebKey(aw.value)
    setAmapWebKeyIsSet(aw.isSet)
    const as = readMaskedSecret(settings.amap_security_code)
    setAmapSecurityCode(as.value)
    setAmapSecurityCodeIsSet(as.isSet)
    setAmapStyle(normalizeAmapStyle(settings.amap_style))
  }, [settings])

  const handleMapClick = useCallback((mapInfo: { latlng: { lat: number; lng: number } }) => {
    setDefaultLat(mapInfo.latlng.lat)
    setDefaultLng(mapInfo.latlng.lng)
  }, [])

  const mapPlaces = useMemo((): Place[] => [{
    id: 1,
    trip_id: 1,
    name: 'Default map center',
    description: '',
    lat: Number(defaultLat) || 48.8566,
    lng: Number(defaultLng) || 2.3522,
    address: '',
    category_id: 0,
    price: null,
    image_url: null,
    google_place_id: null,
    osm_id: null,
    route_geometry: null,
    place_time: null,
    end_time: null,
    created_at: Date(),
  }], [defaultLat, defaultLng])

  // Preview uses typed override, else runtime credentials (never show those in inputs).
  const previewMapboxToken = mapboxToken || mapCredentials.mapbox_access_token || ''
  const previewAmapWebKey = amapWebKey || mapCredentials.amap_web_key || ''
  const previewAmapSecurityCode = amapSecurityCode || mapCredentials.amap_security_code || ''

  const clearMapSecret = async (key: MapSecretKey): Promise<void> => {
    setClearingKey(key)
    try {
      await updateSetting(key, '')
      await loadSettings()
      toast.success(t('settings.mapSecretCleared'))
    } catch (err: unknown) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'common.error'))
    } finally {
      setClearingKey(null)
    }
  }

  const saveMapSettings = async (): Promise<void> => {
    setSaving(true)
    try {
      const patch: Parameters<typeof updateSettings>[0] = {
        map_provider: provider,
        geo_provider: geoProvider,
        amap_style: normalizeAmapStyle(amapStyle),
        map_tile_url: mapTileUrl,
        mapbox_3d_enabled: mapbox3d,
        mapbox_quality_mode: mapboxQuality,
        default_lat: parseFloat(String(defaultLat)),
        default_lng: parseFloat(String(defaultLng)),
        default_zoom: parseInt(String(defaultZoom)),
      }
      // Amap has its own style slot — do not clobber mapbox_style when saving Amap.
      if (provider !== 'amap') {
        const glStyle = provider === 'leaflet'
          ? mapboxStyle
          : normalizeStyleForProvider(provider, mapboxStyle)
        setMapboxStyle(glStyle)
        if (provider === 'maplibre-gl') patch.maplibre_style = glStyle
        else patch.mapbox_style = glStyle
      }
      // Only send secrets when the user typed a new value. Unchanged configured
      // secrets are omitted (same as echoing the mask). Clear uses clearMapSecret.
      if (mapboxToken) patch.mapbox_access_token = mapboxToken
      if (amapWebKey) patch.amap_web_key = amapWebKey
      if (amapSecurityCode) patch.amap_security_code = amapSecurityCode
      await updateSettings(patch)
      toast.success(t('settings.toast.mapSaved'))
    } catch (err: unknown) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'common.error'))
    } finally {
      setSaving(false)
    }
  }

  // 3D is available on every style now — pure satellite uses the
  // mapbox-streets-v8 tileset as a fallback building source.
  const supports3d = true
  const changeProvider = (nextProvider: Provider) => {
    setProvider(nextProvider)
    if (nextProvider !== 'leaflet') setMapboxStyle(styleForProvider(nextProvider, mapboxStyle))
  }

  return (
    <Section title={t('settings.map')} icon={Map}>
      {/* Provider picker — big cards so the choice is obvious */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-2">{t('settings.mapProvider')}</label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => changeProvider('leaflet')}
            className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-colors ${
              provider === 'leaflet'
                ? 'border-slate-900 bg-slate-50 dark:bg-slate-800 dark:border-slate-200'
                : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
            }`}
          >
            <Layers size={18} className="mt-0.5 flex-shrink-0 text-slate-700 dark:text-slate-300" />
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Leaflet</div>
              <div className="hidden sm:block text-xs text-slate-500 mt-0.5">{t('settings.mapLeafletSubtitle')}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => changeProvider('mapbox-gl')}
            className={`relative flex items-start gap-3 p-3 rounded-lg border text-left transition-colors ${
              provider === 'mapbox-gl'
                ? 'border-slate-900 bg-slate-50 dark:bg-slate-800 dark:border-slate-200'
                : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
            }`}
          >
            <Box size={18} className="mt-0.5 flex-shrink-0 text-slate-700 dark:text-slate-300" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                <span className="sm:hidden">Mapbox</span>
                <span className="hidden sm:inline">Mapbox GL</span>
              </div>
              <div className="hidden sm:block text-xs text-slate-500 mt-0.5">{t('settings.mapMapboxSubtitle')}</div>
            </div>
            {/* Experimental badge only on ≥sm; on mobile there's no room next to the title. */}
            <span className="hidden sm:inline-block absolute top-2 right-2 text-[9px] font-semibold tracking-wide uppercase px-1.5 py-[3px] rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 leading-none">
              {t('settings.mapExperimental')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => changeProvider('maplibre-gl')}
            className={`relative flex items-start gap-3 p-3 rounded-lg border text-left transition-colors ${
              provider === 'maplibre-gl'
                ? 'border-slate-900 bg-slate-50 dark:bg-slate-800 dark:border-slate-200'
                : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
            }`}
          >
            <Globe2 size={18} className="mt-0.5 flex-shrink-0 text-slate-700 dark:text-slate-300" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                <span className="sm:hidden">MapLibre</span>
                <span className="hidden sm:inline">MapLibre GL</span>
              </div>
              <div className="hidden sm:block text-xs text-slate-500 mt-0.5">{t('settings.mapMapLibreSubtitle')}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => changeProvider('amap')}
            className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-colors ${
              provider === 'amap'
                ? 'border-slate-900 bg-slate-50 dark:bg-slate-800 dark:border-slate-200'
                : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
            }`}
          >
            <Map size={18} className="mt-0.5 flex-shrink-0 text-slate-700 dark:text-slate-300" />
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">{t('settings.mapAmap')}</div>
              <div className="hidden sm:block text-xs text-slate-500 mt-0.5">{t('settings.mapAmapSubtitle')}</div>
            </div>
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          {t('settings.mapProviderHint')}
        </p>
      </div>

      {/* Geo provider — search / geocoding backend */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('settings.geoProvider')}</label>
        <CustomSelect
          value={geoProvider}
          onChange={(v: string) => setGeoProvider(v as 'auto' | 'google' | 'osm' | 'amap')}
          options={[
            { value: 'auto', label: t('settings.geoProviderAuto') },
            { value: 'google', label: 'Google Places' },
            { value: 'osm', label: 'OpenStreetMap' },
            { value: 'amap', label: t('settings.mapAmap') },
          ]}
          size="sm"
        />
        <p className="text-xs text-slate-400 mt-1">{t('settings.geoProviderHint')}</p>
      </div>

      {/* Amap JS API keys (for map rendering) */}
      {(provider === 'amap' || geoProvider === 'amap') && (
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-medium text-slate-700">{t('settings.amapWebKey')}</label>
              {mapCredentials.overrides?.amap_web_key && (
                <button
                  type="button"
                  onClick={() => clearMapSecret('amap_web_key')}
                  disabled={clearingKey === 'amap_web_key'}
                  className="text-xs text-slate-500 hover:text-slate-800 underline disabled:opacity-50"
                >
                  {t('settings.mapClearOverride')}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showAmapWebKey && amapWebKey ? 'text' : 'password'}
                value={amapWebKey}
                onChange={e => setAmapWebKey(e.target.value)}
                placeholder={amapWebKeyIsSet ? t('settings.configured') : t('settings.keyPlaceholder')}
                className={`w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-slate-400 focus:border-transparent ${amapWebKey ? 'pr-10' : ''}`}
              />
              {amapWebKey ? (
                <button
                  type="button"
                  onClick={() => setShowAmapWebKey(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showAmapWebKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              ) : null}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {amapWebKeyIsSet ? t('settings.mapSecretConfiguredHint') : t('settings.amapWebKeyHint')}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-medium text-slate-700">{t('settings.amapSecurityCode')}</label>
              {mapCredentials.overrides?.amap_security_code && (
                <button
                  type="button"
                  onClick={() => clearMapSecret('amap_security_code')}
                  disabled={clearingKey === 'amap_security_code'}
                  className="text-xs text-slate-500 hover:text-slate-800 underline disabled:opacity-50"
                >
                  {t('settings.mapClearOverride')}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showAmapSecurityCode && amapSecurityCode ? 'text' : 'password'}
                value={amapSecurityCode}
                onChange={e => setAmapSecurityCode(e.target.value)}
                placeholder={amapSecurityCodeIsSet ? t('settings.configured') : t('settings.keyPlaceholder')}
                className={`w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-slate-400 focus:border-transparent ${amapSecurityCode ? 'pr-10' : ''}`}
              />
              {amapSecurityCode ? (
                <button
                  type="button"
                  onClick={() => setShowAmapSecurityCode(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showAmapSecurityCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              ) : null}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {amapSecurityCodeIsSet ? t('settings.mapSecretConfiguredHint') : t('settings.amapSecurityCodeHint')}
            </p>
          </div>
        </div>
      )}

      {provider === 'amap' && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('settings.amapStyle')}</label>
          <AmapStyleDropdown value={amapStyle} onChange={setAmapStyle} />
        </div>
      )}

      {/* Leaflet settings */}
      {provider === 'leaflet' && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('settings.mapTemplate')}</label>
          <CustomSelect
            value={mapTileUrl}
            onChange={(value: string) => { if (value) setMapTileUrl(value) }}
            placeholder={t('settings.mapTemplatePlaceholder.select')}
            options={MAP_PRESETS.map(p => ({ value: p.url, label: p.name }))}
            size="sm"
            style={{ marginBottom: 8 }}
          />
          <input
            type="text"
            value={mapTileUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMapTileUrl(e.target.value)}
            placeholder="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-400 focus:border-transparent"
          />
          <p className="text-xs text-slate-400 mt-1">{t('settings.mapDefaultHint')}</p>
        </div>
      )}

      {/* GL settings */}
      {provider !== 'leaflet' && provider !== 'amap' && (
        <div className="space-y-3">
          {provider === 'mapbox-gl' && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-medium text-slate-700">{t('settings.mapMapboxToken')}</label>
              {mapCredentials.overrides?.mapbox_access_token && (
                <button
                  type="button"
                  onClick={() => clearMapSecret('mapbox_access_token')}
                  disabled={clearingKey === 'mapbox_access_token'}
                  className="text-xs text-slate-500 hover:text-slate-800 underline disabled:opacity-50"
                >
                  {t('settings.mapClearOverride')}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showMapboxToken && mapboxToken ? 'text' : 'password'}
                value={mapboxToken}
                onChange={(e) => setMapboxToken(e.target.value)}
                placeholder={mapboxTokenIsSet ? t('settings.configured') : 'pk.eyJ1Ijoi...'}
                className={`w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-slate-400 focus:border-transparent ${mapboxToken ? 'pr-10' : ''}`}
              />
              {mapboxToken ? (
                <button
                  type="button"
                  onClick={() => setShowMapboxToken(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showMapboxToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              ) : null}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {mapboxTokenIsSet ? (
                t('settings.mapSecretConfiguredHint')
              ) : (
                <>
                  {t('settings.mapMapboxTokenHint')}{' '}
                  <a href="https://account.mapbox.com/access-tokens/" target="_blank" rel="noreferrer" className="underline">
                    {t('settings.mapMapboxTokenLink')}
                  </a>
                </>
              )}
            </p>
          </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{t('settings.mapStyle')}</label>
            <div className="mb-2">
              <StyleDropdown value={mapboxStyle} provider={provider} onChange={setMapboxStyle} />
            </div>
            <input
              type="text"
              value={mapboxStyle}
              onChange={(e) => setMapboxStyle(e.target.value)}
              placeholder={defaultStyleForProvider(provider)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-slate-400 focus:border-transparent"
            />
            <p className="text-xs text-slate-400 mt-1">
              {provider === 'maplibre-gl' ? t('settings.mapOpenFreeMapStyleHint') : t('settings.mapStyleHint')}
            </p>
          </div>

          {provider === 'mapbox-gl' && (
          <>
          <div className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
            supports3d
              ? 'border-slate-200 dark:border-slate-700'
              : 'border-slate-200 opacity-60 dark:border-slate-700'
          }`}>
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-900 dark:text-white">{t('settings.map3dBuildings')}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {t('settings.map3dHint')}
              </div>
            </div>
            <ToggleSwitch
              on={mapbox3d && supports3d}
              onToggle={() => { if (supports3d) setMapbox3d(!mapbox3d) }}
            />
          </div>

          <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-900 dark:text-white flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                <span className="order-2 sm:order-1">{t('settings.mapHighQuality')}</span>
                <span className="order-1 sm:order-2 text-[9px] font-semibold tracking-wide uppercase px-1.5 py-[3px] rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 leading-none">
                  {t('settings.mapExperimental')}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {t('settings.mapHighQualityHint')}{' '}
                <span className="text-amber-600 dark:text-amber-400">{t('settings.mapHighQualityWarning')}</span>
              </div>
            </div>
            <ToggleSwitch on={mapboxQuality} onToggle={() => setMapboxQuality(!mapboxQuality)} />
          </div>

          <div className="text-xs text-slate-400 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <strong className="text-slate-600 dark:text-slate-300">{t('settings.mapTipLabel')}</strong> {t('settings.mapTip')}
          </div>
          </>
          )}
        </div>
      )}

      {/* Default map position — applies regardless of provider */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t('settings.latitude')}</label>
          <input
            type="number"
            step="any"
            value={defaultLat}
            onChange={(e) => setDefaultLat(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-slate-400 focus:border-transparent bg-white dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t('settings.longitude')}</label>
          <input
            type="number"
            step="any"
            value={defaultLng}
            onChange={(e) => setDefaultLng(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-slate-400 focus:border-transparent bg-white dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t('settings.zoom')}</label>
          <input
            type="number"
            min={1}
            max={22}
            step={1}
            value={defaultZoom}
            onChange={(e) => setDefaultZoom(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-slate-400 focus:border-transparent bg-white dark:bg-slate-900"
          />
        </div>
      </div>

      <div>
        <div style={{ position: 'relative', inset: 0, height: '200px', width: '100%' }}>
          {provider === 'amap' ? (
            <AmapMapPreview
              key="amap"
              amapWebKey={previewAmapWebKey}
              amapSecurityCode={previewAmapSecurityCode}
              style={amapStyle}
              lat={parseFloat(String(defaultLat)) || 48.8566}
              lng={parseFloat(String(defaultLng)) || 2.3522}
              zoom={parseInt(String(defaultZoom)) || 10}
              onClick={(ll) => { setDefaultLat(ll.lat); setDefaultLng(ll.lng) }}
            />
          ) : provider === 'mapbox-gl' || provider === 'maplibre-gl' ? (
            <GlMapPreview
              key={provider}
              provider={provider}
              token={previewMapboxToken}
              style={mapboxStyle}
              lat={parseFloat(String(defaultLat)) || 48.8566}
              lng={parseFloat(String(defaultLng)) || 2.3522}
              // Zoom in close so the style's character (3D buildings,
              // satellite texture, label density) is immediately visible.
              zoom={Math.max(parseInt(String(defaultZoom)) || 10, 16)}
              enable3d={provider === 'mapbox-gl' && mapbox3d && supports3d}
              quality={provider === 'mapbox-gl' && mapboxQuality}
              onClick={(ll) => { setDefaultLat(ll.lat); setDefaultLng(ll.lng) }}
            />
          ) : (
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            React.createElement(MapView as any, {
              key: 'leaflet',
              places: mapPlaces,
              dayPlaces: [],
              route: null,
              routeSegments: null,
              selectedPlaceId: null,
              onMarkerClick: null,
              onMapClick: handleMapClick,
              onMapContextMenu: null,
              center: [Number(defaultLat) || 48.8566, Number(defaultLng) || 2.3522],
              zoom: Number(defaultZoom) || 10,
              tileUrl: mapTileUrl,
              fitKey: null,
              dayOrderMap: [],
              leftWidth: 0,
              rightWidth: 0,
              hasInspector: false,
            })
          )}
        </div>
      </div>

      <button
        onClick={saveMapSettings}
        disabled={saving}
        className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg text-sm hover:bg-slate-700 disabled:bg-slate-400"
      >
        {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save className="w-4 h-4" />}
        {t('settings.saveMap')}
      </button>
    </Section>
  )
}

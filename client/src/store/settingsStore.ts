import { create } from 'zustand'
import { settingsApi, type MapCredentials } from '../api/client'
import type { Settings } from '../types'
import { DEFAULT_APPEARANCE, MASKED_SETTING_VALUE } from '@trek/shared'
import { SUPPORTED_LANGUAGE_CODES } from '../i18n/supportedLanguages'

const EMPTY_MAP_CREDENTIALS: MapCredentials = {
  mapbox_access_token: '',
  amap_web_key: '',
  amap_security_code: '',
  overrides: {
    mapbox_access_token: false,
    amap_web_key: false,
    amap_security_code: false,
  },
}

const MAP_SECRET_KEYS = ['mapbox_access_token', 'amap_web_key', 'amap_security_code'] as const
type MapSecretKey = (typeof MAP_SECRET_KEYS)[number]

function normalizeMapCredentials(creds: Partial<MapCredentials> | null | undefined): MapCredentials {
  return {
    mapbox_access_token: creds?.mapbox_access_token || '',
    amap_web_key: creds?.amap_web_key || '',
    amap_security_code: creds?.amap_security_code || '',
    overrides: {
      mapbox_access_token: !!creds?.overrides?.mapbox_access_token,
      amap_web_key: !!creds?.overrides?.amap_web_key,
      amap_security_code: !!creds?.overrides?.amap_security_code,
    },
  }
}

/** Keep plaintext map secrets out of the settings blob used by forms. */
function maskSecretsInLocalPatch(patch: Partial<Settings>): Partial<Settings> {
  const localPatch: Partial<Settings> = { ...patch }
  for (const key of MAP_SECRET_KEYS) {
    if (!(key in localPatch)) continue
    const val = localPatch[key]
    if (typeof val === 'string' && val && val !== MASKED_SETTING_VALUE) {
      localPatch[key] = MASKED_SETTING_VALUE
    }
  }
  return localPatch
}

function patchChangesMapSecret(settingsObj: Partial<Settings>): boolean {
  return MAP_SECRET_KEYS.some((key) => {
    if (!(key in settingsObj)) return false
    const val = settingsObj[key]
    // Real change: new plaintext or clear (empty). Mask echo is not a change.
    return val !== MASKED_SETTING_VALUE
  })
}

interface SettingsState {
  settings: Settings
  /** Plaintext Mapbox/Amap JS credentials for map SDK init (not for settings forms). */
  mapCredentials: MapCredentials
  isLoaded: boolean

  loadSettings: () => Promise<void>
  refreshMapCredentials: () => Promise<void>
  updateSetting: (key: keyof Settings, value: Settings[keyof Settings]) => Promise<void>
  setLanguageLocal: (lang: string) => void
  setLanguageTransient: (lang: string) => void
  updateSettings: (settingsObj: Partial<Settings>) => Promise<void>
}

// Returns true when the user has explicitly chosen a language (persisted in localStorage).
// Use this instead of reading localStorage directly so the key stays encapsulated here.
export const hasStoredLanguage = (): boolean =>
  typeof localStorage !== 'undefined' && !!localStorage.getItem('app_language')

// The effective client-side defaults for a fresh instance. The server sends no value for
// a setting an admin hasn't defaulted (see settingsService.getAdminUserDefaults), so these
// are what a brand-new user actually sees. Keep them internally consistent — one
// measurement system, not °F alongside kilometres — and note that DisplaySettingsTab
// imports these same values for its fallbacks, so the store default and the UI fallback
// can't drift apart again.
export const DEFAULT_SETTINGS: Settings = {
  map_tile_url: '',
  dark_mode: false,
  // Empty = no personal display currency, so Costs falls back to the trip's own.
  default_currency: '',
  language: localStorage.getItem('app_language') || 'en',
  temperature_unit: 'celsius',
  distance_unit: 'metric',
  time_format: '24h',
  show_place_description: false,
  optimize_from_accommodation: true,
  map_provider: 'leaflet',
  geo_provider: 'auto',
  amap_web_key: '',
  amap_security_code: '',
  amap_style: 'normal',
  default_lat: 48.8566,
  default_lng: 2.3522,
  default_zoom: 10,
  map_poi_pill_enabled: true,
  mapbox_access_token: '',
  mapbox_style: 'mapbox://styles/mapbox/standard',
  maplibre_style: '',
  mapbox_3d_enabled: true,
  mapbox_quality_mode: false,
  dashboard_fx_from: 'EUR',
  dashboard_fx_to: 'USD',
  appearance: DEFAULT_APPEARANCE,
  // dashboard_timezones is intentionally left unset so the widget can tell "never
  // chosen" (fall back to home + defaults) from an explicitly emptied list.
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  mapCredentials: { ...EMPTY_MAP_CREDENTIALS },
  isLoaded: false,

  loadSettings: async () => {
    try {
      const data = await settingsApi.get()
      let nextCreds: MapCredentials | null = null
      try {
        nextCreds = normalizeMapCredentials(await settingsApi.getMapCredentials())
      } catch (err: unknown) {
        // Keep prior credentials — a failed fetch must not look like "no key configured".
        console.error('Failed to load map credentials:', err)
      }
      set((state) => ({
        settings: { ...state.settings, ...data.settings },
        ...(nextCreds ? { mapCredentials: nextCreds } : {}),
        isLoaded: true,
      }))
    } catch (err: unknown) {
      set({ isLoaded: true })
      console.error('Failed to load settings:', err)
    }
  },

  refreshMapCredentials: async () => {
    try {
      const creds = await settingsApi.getMapCredentials()
      set({ mapCredentials: normalizeMapCredentials(creds) })
    } catch (err: unknown) {
      console.error('Failed to refresh map credentials:', err)
    }
  },

  updateSetting: async (key: keyof Settings, value: Settings[keyof Settings]) => {
    const prev = get().settings
    const localValue = maskSecretsInLocalPatch({ [key]: value } as Partial<Settings>)[key as MapSecretKey] ?? value
    set((state) => ({
      settings: { ...state.settings, [key]: localValue },
    }))
    if (key === 'language') localStorage.setItem('app_language', value as string)
    try {
      await settingsApi.set(key, value)
      if ((MAP_SECRET_KEYS as readonly string[]).includes(key) && value !== MASKED_SETTING_VALUE) {
        await get().refreshMapCredentials()
      }
    } catch (err: unknown) {
      set({ settings: prev })
      console.error('Failed to save setting:', err)
      throw err
    }
  },

  setLanguageLocal: (lang: string) => {
    localStorage.setItem('app_language', lang)
    set((state) => ({ settings: { ...state.settings, language: lang } }))
  },

  // Applies a language for the current session without persisting to localStorage.
  // Used for automatic detection (browser/server default) — only explicit user
  // choices via the UI should be persisted.
  setLanguageTransient: (lang: string) => {
    if (!SUPPORTED_LANGUAGE_CODES.includes(lang)) return
    set((state) => ({ settings: { ...state.settings, language: lang } }))
  },

  updateSettings: async (settingsObj: Partial<Settings>) => {
    const prev = get().settings
    set((state) => ({
      settings: { ...state.settings, ...maskSecretsInLocalPatch(settingsObj) },
    }))
    try {
      await settingsApi.setBulk(settingsObj)
      if (patchChangesMapSecret(settingsObj)) {
        await get().refreshMapCredentials()
      }
    } catch (err: unknown) {
      set({ settings: prev })
      console.error('Failed to save settings:', err)
      throw err
    }
  },
}))

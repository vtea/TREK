import { createContext, useContext, type ReactNode } from 'react'

/**
 * Owner map config embedded in public share payloads. When present, map Auto
 * routers and renderers prefer these values over the logged-in settings store
 * (anonymous viewers have no store credentials).
 */
export interface PublicMapConfig {
  map_provider?: string
  map_tile_url?: string
  amap_web_key?: string
  amap_security_code?: string
  amap_style?: string
  mapbox_access_token?: string
  mapbox_style?: string
  maplibre_style?: string
}

const MapConfigOverrideContext = createContext<PublicMapConfig | null>(null)

export function MapConfigOverrideProvider({
  value,
  children,
}: {
  value: PublicMapConfig | null | undefined
  children: ReactNode
}) {
  return (
    <MapConfigOverrideContext.Provider value={value ?? null}>
      {children}
    </MapConfigOverrideContext.Provider>
  )
}

export function useMapConfigOverride(): PublicMapConfig | null {
  return useContext(MapConfigOverrideContext)
}

/** Imperative handle shared by all Atlas map provider components. */
export interface AtlasMapHandle {
  fitCountryBounds: (countryCode: string) => void
  flyToPoint: (lat: number, lng: number, zoom?: number) => void
  invalidateSize: () => void
  /** A2 codes whose country geometry intersects the current viewport. */
  getVisibleCountryCodes: () => string[]
}

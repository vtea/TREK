import type { RefObject } from 'react'
import type { GeoJsonFeatureCollection } from '../../types'
import type { TranslationFn } from '../../types'
import type { AtlasData, BucketItem } from './atlasModel'

export type VisitedRegionEntry = {
  code: string
  name: string
  placeCount: number
  manuallyMarked?: boolean
}

export type AtlasSearchResult =
  | { kind: 'country'; code: string; label: string }
  | { kind: 'city'; name: string; address?: string; lat: number; lng: number }

export type AtlasConfirmAction = {
  type: 'mark' | 'unmark' | 'choose' | 'bucket' | 'choose-region' | 'unmark-region' | 'choose-city'
  code: string
  name: string
  regionCode?: string
  countryName?: string
  lat?: number
  lng?: number
  address?: string
}

export type AtlasFitViewTarget = { lat: number; lng: number; zoom?: number }

export interface AtlasMapProps {
  dark: boolean
  geoData: GeoJsonFeatureCollection | null
  data: AtlasData | null
  visitedRegions: Record<string, VisitedRegionEntry[]>
  regionGeoCache: Record<string, GeoJsonFeatureCollection>
  regionGeoLoaded: number
  bucketList: BucketItem[]
  regionTooltipRef: RefObject<HTMLDivElement | null>
  onMarkCountry: (code: string, name: string) => void
  onUnmarkCountry: (code: string) => void
  onRegionConfirm: (action: AtlasConfirmAction) => void
  onCountryDetail: (code: string) => void
  onLoadRegionsForViewport: () => void
  resolveName: (code: string) => string
  language: string
  t: TranslationFn
  fitCountryCode: string | null
  onFitCountryDone: () => void
  fitViewTarget: AtlasFitViewTarget | null
  onFitViewDone: () => void
}

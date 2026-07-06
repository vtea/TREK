import tzlookup from 'tz-lookup'
import type { Day } from '../../types'
import type { Airport } from './AirportSelect'

export function tzAt(lat: number, lng: number): string {
  try { return tzlookup(lat, lng) } catch { return 'UTC' }
}

export function dateYMDInTz(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

export function timeHHmmInTz(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}

export function fmtTimeInTz(iso: string | null, tz: string, is12h: boolean): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat(is12h ? 'en-US' : 'en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: is12h }).format(new Date(iso))
  } catch { return '—' }
}

export interface AviationEndpointDto {
  iata: string
  name: string
  lat: number
  lng: number
  tz: string
}

export interface AviationResultDto {
  callsign: string
  airline: string | null
  flightNumber: string
  from: AviationEndpointDto
  to: AviationEndpointDto
  departureTime: string | null
  arrivalTime: string | null
  source: 'opensky'
  confidence: 'confirmed' | 'route_only'
}

export interface RailLegDto {
  trainNumber: string | null
  from: { name: string; lat: number; lng: number }
  to: { name: string; lat: number; lng: number }
  departure: string
  arrival: string
  platform: string | null
}

export interface RailJourneyDto {
  trainNumber: string | null
  from: { name: string; lat: number; lng: number }
  to: { name: string; lat: number; lng: number }
  departureTime: string
  arrivalTime: string
  duration: number
  transfers: number
  legs: RailLegDto[]
  source: 'db'
}

function endpointFromAirport(a: AviationEndpointDto, role: 'from' | 'to', sequence: number, date: string | null, time: string | null) {
  return {
    role, sequence,
    name: a.name,
    code: a.iata,
    lat: a.lat, lng: a.lng,
    timezone: a.tz,
    local_date: date,
    local_time: time,
  }
}

function endpointFromLocation(name: string, lat: number, lng: number, role: 'from' | 'to', sequence: number, date: string | null, time: string | null) {
  return {
    role, sequence,
    name,
    code: null,
    lat, lng,
    timezone: tzAt(lat, lng),
    local_date: date,
    local_time: time,
  }
}

export function buildFlightPayload(result: AviationResultDto, day: Day, days: Day[]) {
  const from = result.from
  const to = result.to
  const depDate = result.departureTime ? dateYMDInTz(result.departureTime, from.tz) : day.date
  const depTime = result.departureTime ? timeHHmmInTz(result.departureTime, from.tz) : ''
  const arrDate = result.arrivalTime ? dateYMDInTz(result.arrivalTime, to.tz) : depDate
  const arrTime = result.arrivalTime ? timeHHmmInTz(result.arrivalTime, to.tz) : ''
  const endDay = arrDate !== depDate ? days.find(d => d.date === arrDate) : null
  const endDayMissing = arrDate !== depDate && !endDay

  return {
    title: `${result.flightNumber} ${from.iata} → ${to.iata}`,
    type: 'flight',
    status: result.confidence === 'confirmed' ? 'confirmed' : 'pending',
    day_id: day.id,
    end_day_id: endDay?.id ?? (endDayMissing ? null : day.id),
    reservation_time: depTime ? `${depDate}T${depTime}` : null,
    reservation_end_time: arrTime ? `${arrDate}T${arrTime}` : null,
    location: null,
    confirmation_number: null,
    notes: null,
    metadata: {
      airline: result.airline,
      flight_number: result.flightNumber,
      departure_airport: from.iata,
      departure_timezone: from.tz,
      arrival_airport: to.iata,
      arrival_timezone: to.tz,
    },
    endpoints: [
      endpointFromAirport(from, 'from', 0, depDate, depTime || null),
      endpointFromAirport(to, 'to', 1, arrDate, arrTime || null),
    ],
    needs_review: result.confidence === 'route_only' || endDayMissing,
  }
}

export function buildTrainPayload(result: RailJourneyDto, day: Day, days: Day[]) {
  const tzFrom = tzAt(result.from.lat, result.from.lng)
  const tzTo = tzAt(result.to.lat, result.to.lng)
  const depDate = dateYMDInTz(result.departureTime, tzFrom)
  const depTime = timeHHmmInTz(result.departureTime, tzFrom)
  const arrDate = dateYMDInTz(result.arrivalTime, tzTo)
  const arrTime = timeHHmmInTz(result.arrivalTime, tzTo)
  const endDay = arrDate !== depDate ? days.find(d => d.date === arrDate) : null
  const endDayMissing = arrDate !== depDate && !endDay
  const platform = result.legs[0]?.platform || null

  return {
    title: `${result.trainNumber || ''} ${result.from.name} → ${result.to.name}`.trim(),
    type: 'train',
    status: 'confirmed',
    day_id: day.id,
    end_day_id: endDay?.id ?? (endDayMissing ? null : day.id),
    reservation_time: `${depDate}T${depTime}`,
    reservation_end_time: `${arrDate}T${arrTime}`,
    location: null,
    confirmation_number: null,
    notes: null,
    metadata: {
      train_number: result.trainNumber,
      platform,
    },
    endpoints: [
      endpointFromLocation(result.from.name, result.from.lat, result.from.lng, 'from', 0, depDate, depTime),
      endpointFromLocation(result.to.name, result.to.lat, result.to.lng, 'to', 1, arrDate, arrTime),
    ],
    needs_review: endDayMissing,
  }
}

/** Map AviationEndpointDto to AirportSelect shape. */
export function airportFromDto(a: AviationEndpointDto): Airport {
  return {
    iata: a.iata,
    icao: null,
    name: a.name,
    city: a.name.replace(/\s*\([A-Z]{3}\)\s*$/, ''),
    country: '',
    lat: a.lat,
    lng: a.lng,
    tz: a.tz,
  }
}

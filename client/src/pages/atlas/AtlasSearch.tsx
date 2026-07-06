import React from 'react'
import { Search, X, ChevronRight, MapPin, Loader2 } from 'lucide-react'
import type { TranslationFn } from '../../types'
import type { AtlasSearchResult } from './atlasMapTypes'
import { atlasSearchResultKey } from './atlasSearchMerge'

interface AtlasSearchProps {
  dark: boolean
  t: TranslationFn
  search: string
  onSearchChange: (v: string) => void
  results: AtlasSearchResult[]
  open: boolean
  setOpen: (v: boolean) => void
  loading: boolean
  onSelect: (result: AtlasSearchResult) => void
}

export default function AtlasSearch({
  dark, t, search, onSearchChange, results, open, setOpen, loading, onSelect,
}: AtlasSearchProps): React.ReactElement {
  return (
    <div
      className="absolute z-20 flex justify-center"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 14px)', left: 0, right: 0, pointerEvents: 'none' }}
    >
      <div style={{ width: 'min(520px, calc(100vw - 28px))', pointerEvents: 'auto' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 16,
          border: '1px solid ' + (dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)'),
          background: dark ? 'rgba(10,10,15,0.55)' : 'rgba(255,255,255,0.55)',
          backdropFilter: 'blur(18px) saturate(180%)',
          WebkitBackdropFilter: 'blur(18px) saturate(180%)',
          boxShadow: dark ? '0 8px 26px rgba(0,0,0,0.25)' : '0 8px 26px rgba(0,0,0,0.10)',
        }}>
          <Search size={16} className="text-content-faint" style={{ flexShrink: 0 }} />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpen(false)
                return
              }
              if (e.key === 'Enter') {
                const first = results[0]
                if (first) onSelect(first)
              }
            }}
            placeholder={t('atlas.searchPlace')}
            autoComplete="off"
            spellCheck={false}
            className="text-content"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 'calc(13px * var(--fs-scale-body, 1))',
              fontFamily: 'inherit',
            }}
          />
          {loading && (
            <Loader2 size={14} className="text-content-faint animate-spin" style={{ flexShrink: 0 }} />
          )}
          {search.trim() && (
            <button
              onClick={() => onSearchChange('')}
              className="text-content-faint"
              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 2, display: 'flex' }}
              aria-label="Clear"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {open && results.length > 0 && (
          <div
            style={{
              marginTop: 8,
              borderRadius: 14,
              overflow: 'hidden',
              border: '1px solid ' + (dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)'),
              background: dark ? 'rgba(10,10,15,0.75)' : 'rgba(255,255,255,0.75)',
              backdropFilter: 'blur(18px) saturate(180%)',
              WebkitBackdropFilter: 'blur(18px) saturate(180%)',
              boxShadow: dark ? '0 12px 30px rgba(0,0,0,0.35)' : '0 12px 30px rgba(0,0,0,0.12)',
            }}
            onMouseLeave={() => setOpen(false)}
          >
            {results.map((r) => (
              <button
                key={atlasSearchResultKey(r)}
                onClick={() => onSelect(r)}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontFamily: 'inherit',
                  textAlign: 'left',
                  borderBottom: '1px solid ' + (dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'),
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  {r.kind === 'country' ? (
                    <img src={`https://flagcdn.com/w40/${r.code.toLowerCase()}.png`} alt={r.code} style={{ width: 28, height: 20, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <span style={{ width: 28, height: 28, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', flexShrink: 0 }}>
                      <MapPin size={14} className="text-content-faint" />
                    </span>
                  )}
                  <span style={{ minWidth: 0 }}>
                    <span className="text-content" style={{ display: 'block', fontSize: 'calc(13px * var(--fs-scale-body, 1))', fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.kind === 'country' ? r.label : r.name}
                    </span>
                    {r.kind === 'city' && r.address && (
                      <span className="text-content-faint" style={{ display: 'block', fontSize: 'calc(11px * var(--fs-scale-caption, 1))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                        {r.address}
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight size={16} className="text-content-faint" style={{ flexShrink: 0 }} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

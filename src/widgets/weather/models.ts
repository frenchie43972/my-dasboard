import { isJapan, isUS, type Place } from '../../lib/location'

export interface ModelInfo {
  id: string
  label: string
  /** Higher-resolution regional model: gets a 1.5× head start before accuracy scores exist. */
  regional?: boolean
}

export const MODEL_INFO: Record<string, ModelInfo> = {
  jma_seamless: { id: 'jma_seamless', label: 'JMA (Japan)', regional: true },
  ecmwf_ifs025: { id: 'ecmwf_ifs025', label: 'ECMWF (Europe)' },
  icon_seamless: { id: 'icon_seamless', label: 'ICON (Germany)' },
  gfs_seamless: { id: 'gfs_seamless', label: 'GFS / HRRR (USA)' },
  ukmo_seamless: { id: 'ukmo_seamless', label: 'UK Met Office' },
  gem_seamless: { id: 'gem_seamless', label: 'GEM (Canada)' },
  meteofrance_seamless: { id: 'meteofrance_seamless', label: 'Météo-France' },
}

export function modelsFor(place: Place): string[] {
  if (isJapan(place)) return ['jma_seamless', 'ecmwf_ifs025', 'icon_seamless', 'gfs_seamless', 'ukmo_seamless']
  if (isUS(place)) return ['gfs_seamless', 'ecmwf_ifs025', 'icon_seamless', 'gem_seamless', 'ukmo_seamless']
  return ['ecmwf_ifs025', 'icon_seamless', 'gfs_seamless', 'ukmo_seamless', 'meteofrance_seamless']
}

export function priorWeights(place: Place, models: string[]): Record<string, number> {
  const w: Record<string, number> = {}
  for (const m of models) {
    const regional = MODEL_INFO[m]?.regional || (isUS(place) && m === 'gfs_seamless')
    w[m] = regional ? 1.5 : 1
  }
  return w
}

export const modelLabel = (id: string) => MODEL_INFO[id]?.label ?? id

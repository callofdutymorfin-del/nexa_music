import { EqPreset, TenBandGains } from '../types/player';

export const EQ_FREQUENCIES: readonly number[] = [
  32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export const EQ_FREQUENCY_LABELS: readonly string[] = [
  '32Hz',
  '64Hz',
  '125Hz',
  '250Hz',
  '500Hz',
  '1kHz',
  '2kHz',
  '4kHz',
  '8kHz',
  '16kHz',
] as const;

export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;

export const FLAT_EQ_BANDS: TenBandGains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export const TEN_BAND_EQ_PRESETS: EqPreset[] = [
  {
    id: 'flat',
    name: 'Flat',
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'bass-boost',
    name: 'Bass Boost',
    bands: [7, 6, 5, 3, 1, 0, 0, 1, 1, 2],
  },
  {
    id: 'pop',
    name: 'Pop',
    bands: [-1, 2, 4, 4, 2, 0, -1, 1, 3, 3],
  },
  {
    id: 'rock',
    name: 'Rock',
    bands: [5, 4, 2, -1, -2, -1, 2, 4, 5, 5],
  },
  {
    id: 'classical',
    name: 'Classical',
    bands: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  },
  {
    id: 'electronic',
    name: 'Electronic',
    bands: [6, 5, 2, 0, -2, 1, 2, 4, 5, 6],
  },
  {
    id: 'vocal',
    name: 'Vocal',
    bands: [-3, -2, -1, 1, 4, 5, 4, 2, 0, -1],
  },
];

export function clampEqGain(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, Math.round(db * 2) / 2));
}

export function detectMatchingPresetId(bands: readonly number[]): string {
  for (const preset of TEN_BAND_EQ_PRESETS) {
    if (
      preset.bands.length === bands.length &&
      preset.bands.every((val, i) => Math.abs(val - bands[i]) < 0.01)
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

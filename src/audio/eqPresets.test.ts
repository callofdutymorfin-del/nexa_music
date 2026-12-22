import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EQ_FREQUENCIES,
  EQ_FREQUENCY_LABELS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  FLAT_EQ_BANDS,
  TEN_BAND_EQ_PRESETS,
  clampEqGain,
  detectMatchingPresetId,
} from './eqPresets.ts';

describe('10-band EQ presets and gain clamping', () => {
  it('defines exactly 10 standard frequency bands from 32Hz to 16kHz', () => {
    assert.deepEqual(
      EQ_FREQUENCIES,
      [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
    );
    assert.deepEqual(EQ_FREQUENCY_LABELS, [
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
    ]);
    assert.equal(FLAT_EQ_BANDS.length, 10);
    assert.ok(FLAT_EQ_BANDS.every((db) => db === 0));
  });

  it('includes all 7 required presets with valid 10-band values within -12..+12 dB', () => {
    const names = TEN_BAND_EQ_PRESETS.map((p) => p.name);
    assert.deepEqual(names, [
      'Flat',
      'Bass Boost',
      'Pop',
      'Rock',
      'Classical',
      'Electronic',
      'Vocal',
    ]);

    for (const preset of TEN_BAND_EQ_PRESETS) {
      assert.equal(preset.bands.length, 10);
      for (const db of preset.bands) {
        assert.ok(db >= EQ_MIN_DB && db <= EQ_MAX_DB);
      }
    }
  });

  it('clamps out-of-range and non-finite gains to [-12, 12] in 0.5dB increments', () => {
    assert.equal(clampEqGain(-25), -12);
    assert.equal(clampEqGain(19.4), 12);
    assert.equal(clampEqGain(3.26), 3.5);
    assert.equal(clampEqGain(Number.NaN), 0);
    assert.equal(clampEqGain(Number.POSITIVE_INFINITY), 0);
  });

  it('detects matching presets accurately and falls back to custom', () => {
    for (const preset of TEN_BAND_EQ_PRESETS) {
      assert.equal(detectMatchingPresetId(preset.bands), preset.id);
    }
    assert.equal(
      detectMatchingPresetId([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      'custom'
    );
  });
});

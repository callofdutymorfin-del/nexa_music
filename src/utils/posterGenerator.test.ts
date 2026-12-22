import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getPosterTheme,
  hashStringSeed,
  nextPosterThemeIndex,
  POSTER_THEMES,
  wrapPosterLines,
} from './posterGenerator';

describe('Built-in Poster Generator pure logic', () => {
  it('provides multiple distinct dark glassmorphic poster themes and cycles cleanly', () => {
    assert.ok(POSTER_THEMES.length >= 6);
    const styles = new Set(POSTER_THEMES.map((t) => t.style));
    assert.ok(styles.has('waveform'));
    assert.ok(styles.has('orbital'));
    assert.ok(styles.has('prism'));

    assert.equal(getPosterTheme(0).id, POSTER_THEMES[0].id);
    assert.equal(
      getPosterTheme(-1).id,
      POSTER_THEMES[POSTER_THEMES.length - 1].id
    );
    assert.equal(
      getPosterTheme(POSTER_THEMES.length + 2).id,
      POSTER_THEMES[2].id
    );

    const first = nextPosterThemeIndex(undefined, 'Midnight Echoes|Luna Ray');
    assert.ok(first >= 0 && first < POSTER_THEMES.length);
    const second = nextPosterThemeIndex(first, 'Midnight Echoes|Luna Ray');
    assert.equal(second, (first + 1) % POSTER_THEMES.length);
  });

  it('produces deterministic hash seeds and wraps long track titles cleanly', () => {
    assert.equal(hashStringSeed('Track A'), hashStringSeed('Track A'));
    assert.notEqual(hashStringSeed('Track A'), hashStringSeed('Track B'));

    assert.deepEqual(wrapPosterLines('   '), ['Untitled Track']);
    assert.deepEqual(wrapPosterLines('Short Title', 18, 2), ['Short Title']);

    const wrapped = wrapPosterLines(
      'A Very Long Instrumental Ambient Track Title That Exceeds Two Lines',
      18,
      2
    );
    assert.equal(wrapped.length, 2);
    assert.ok(wrapped[1].endsWith('…'));
  });
});

/**
 * Generates lush, pleasant, seamlessly loopable ambient synth WAV blobs
 * for built-in sample tracks so they route cleanly through the real HTML5 <audio>
 * + Web Audio API 10-band EQ + AnalyserNode pipeline.
 */

interface AmbientPatch {
  chords: number[][]; // 4 chords in Hz
  bassRoots: number[]; // bass root per chord in Hz
  tempoBpm: number;
  shimmerHz: number;
  brightness: number; // 0.3..1.0
}

const TRACK_PATCHES: Record<string, AmbientPatch> = {
  // Midnight Echoes — D minor 9 nocturnal dream-pop pad
  'midnight-echoes': {
    chords: [
      [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
      [116.54, 174.61, 220.0, 261.63, 329.63], // Bbmaj9
      [130.81, 196.0, 246.94, 293.66, 392.0], // Cmaj9
      [110.0, 164.81, 220.0, 261.63, 329.63], // Am7
    ],
    bassRoots: [73.42, 58.27, 65.41, 55.0],
    tempoBpm: 92,
    shimmerHz: 659.25,
    brightness: 0.72,
  },
  // Solaris Drift — F# major warm radiant synthwave swells
  'solaris-drift': {
    chords: [
      [185.0, 233.08, 277.18, 369.99], // F#maj
      [138.59, 207.65, 277.18, 329.63], // C#sus4
      [155.56, 233.08, 277.18, 369.99], // D#m7
      [123.47, 185.0, 233.08, 293.66], // Bmaj7
    ],
    bassRoots: [92.5, 69.3, 77.78, 61.74],
    tempoBpm: 100,
    shimmerHz: 739.99,
    brightness: 0.85,
  },
  // Velvet Static — G minor lush downtempo R&B Rhodes chords
  'velvet-static': {
    chords: [
      [196.0, 233.08, 293.66, 349.23, 440.0], // Gm9
      [155.56, 196.0, 233.08, 293.66, 349.23], // Ebmaj9
      [130.81, 196.0, 233.08, 293.66, 392.0], // Cm9
      [146.83, 220.0, 261.63, 329.63, 392.0], // D7sus4
    ],
    bassRoots: [98.0, 77.78, 65.41, 73.42],
    tempoBpm: 84,
    shimmerHz: 587.33,
    brightness: 0.62,
  },
  // Glacier Pulse — E minor crisp Nordic melodic arpeggiated shimmer
  'glacier-pulse': {
    chords: [
      [164.81, 246.94, 293.66, 369.99, 493.88], // Em9
      [130.81, 196.0, 246.94, 329.63, 392.0], // Cmaj7
      [196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9
      [146.83, 220.0, 293.66, 369.99, 440.0], // Dadd9
    ],
    bassRoots: [82.41, 65.41, 98.0, 73.42],
    tempoBpm: 112,
    shimmerHz: 987.77,
    brightness: 0.9,
  },
  // Kyoto Rain 2AM — F major / D minor warm lo-fi nu-jazz electric piano
  'kyoto-rain': {
    chords: [
      [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
      [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
      [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
      [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    ],
    bassRoots: [87.31, 82.41, 73.42, 65.41],
    tempoBpm: 78,
    shimmerHz: 523.25,
    brightness: 0.58,
  },
};

const generatedBlobUrlCache = new Map<string, string>();

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes stereo Float32 samples (-1..1) into a standard 16-bit PCM WAV Blob.
 */
export function encodeStereoWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): Blob {
  const numChannels = 2;
  const numFrames = left.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export const SYNTH_LOOP_DURATION_SECONDS = 16;

/**
 * Returns a cached blob: URL containing a lush 16-second stereo ambient synth WAV
 * tailored to the sample track ID.
 */
export function getSampleSynthAudioUrl(trackId: string): string {
  const cached = generatedBlobUrlCache.get(trackId);
  if (cached) return cached;

  const patch = TRACK_PATCHES[trackId] ?? TRACK_PATCHES['midnight-echoes'];
  const sampleRate = 22050;
  const duration = SYNTH_LOOP_DURATION_SECONDS;
  const totalSamples = sampleRate * duration;
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const chordDuration = duration / patch.chords.length; // 4s per chord
  const beatDuration = 60 / patch.tempoBpm;
  const twoPi = Math.PI * 2;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(
      patch.chords.length - 1,
      Math.floor(t / chordDuration)
    );
    const localT = t - chordIdx * chordDuration;
    const chord = patch.chords[chordIdx];
    const bassFreq = patch.bassRoots[chordIdx];

    // Smooth crossfade envelope per chord (seamless start & end)
    const attack = Math.min(1, localT / 0.65);
    const release = Math.min(1, (chordDuration - localT) / 0.75);
    const padEnv = Math.sin((attack * Math.PI) / 2) * Math.sin((release * Math.PI) / 2);

    // Subtle rhythmic sidechain / breathing pulse
    const beatPhase = (t % beatDuration) / beatDuration;
    const pulseEnv = 0.78 + 0.22 * Math.sin(beatPhase * Math.PI);

    // Warm sub bass with gentle 2nd harmonic
    const bass =
      (Math.sin(twoPi * bassFreq * t) * 0.75 +
        Math.sin(twoPi * bassFreq * 2 * t) * 0.25) *
      0.24 *
      padEnv *
      pulseEnv;

    // Lush detuned stereo ambient chord pad
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      const detune = 1 + (n % 2 === 0 ? 0.0022 : -0.0022);
      const voiceL =
        Math.sin(twoPi * f * t) +
        0.22 * patch.brightness * Math.sin(twoPi * f * 2 * t + 0.4);
      const voiceR =
        Math.sin(twoPi * f * detune * t + 0.35) +
        0.22 * patch.brightness * Math.sin(twoPi * f * 2 * detune * t + 0.9);
      padL += voiceL;
      padR += voiceR;
    }
    const padScale = (0.34 / chord.length) * padEnv * pulseEnv;
    padL *= padScale;
    padR *= padScale;

    // Delicate Rhodes-style bell arpeggio pluck every half-beat
    const arpStepDuration = beatDuration / 2;
    const arpIdx = Math.floor(t / arpStepDuration);
    const arpLocalT = t - arpIdx * arpStepDuration;
    const arpNote = chord[arpIdx % chord.length] * 2;
    const arpEnv = Math.exp(-arpLocalT * 6.5) * 0.12 * patch.brightness;
    const arpTone =
      Math.sin(twoPi * arpNote * t) * 0.8 +
      Math.sin(twoPi * arpNote * 3 * t) * 0.2;
    const panL = arpIdx % 2 === 0 ? 0.82 : 0.42;
    const panR = arpIdx % 2 === 0 ? 0.42 : 0.82;

    // Gentle high atmospheric shimmer swell
    const shimmerLfo = 0.5 + 0.5 * Math.sin(twoPi * 0.25 * t);
    const shimmer =
      Math.sin(twoPi * patch.shimmerHz * t) *
      0.03 *
      patch.brightness *
      shimmerLfo;

    // Global seamless loop edge micro-fade (50ms) to guarantee zero clicks on loop wrap
    const loopFade =
      t < 0.05
        ? t / 0.05
        : duration - t < 0.05
          ? (duration - t) / 0.05
          : 1;

    // Soft tanh saturation for warm studio mastering feel
    left[i] = Math.tanh((bass + padL + arpTone * arpEnv * panL + shimmer) * 1.1) * 0.78 * loopFade;
    right[i] = Math.tanh((bass + padR + arpTone * arpEnv * panR - shimmer) * 1.1) * 0.78 * loopFade;
  }

  const wavBlob = encodeStereoWav(left, right, sampleRate);
  const url = URL.createObjectURL(wavBlob);
  generatedBlobUrlCache.set(trackId, url);
  return url;
}

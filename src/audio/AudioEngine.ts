import { AudioOutputDeviceInfo, TenBandGains, Track } from '../types/player';
import { clampEqGain, EQ_FREQUENCIES, FLAT_EQ_BANDS } from './eqPresets';
import {
  getSampleSynthAudioUrl,
  SYNTH_LOOP_DURATION_SECONDS,
} from './synthGenerator';

export interface AudioEngineCallbacks {
  onTimeUpdate?: (currentTime: number) => void;
  onDurationChange?: (duration: number) => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

/**
 * Real Web Audio API playback engine routing an HTML5 <audio> element through:
 * MediaElementAudioSourceNode -> 10 BiquadFilterNode bands -> GainNode -> AnalyserNode -> destination.
 */
export class AudioEngine {
  private audio: HTMLAudioElement;
  private context: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private frequencyData: Uint8Array<ArrayBuffer> | null = null;

  private callbacks: AudioEngineCallbacks;
  private eqGains: TenBandGains = [...FLAT_EQ_BANDS];
  private eqEnabled = true;
  private volume = 0.58; // 0..1
  private muted = false;

  // Virtual clock support for built-in synthesized ambient loops so they preserve
  // realistic full durations (e.g. 3:47) while streaming real audio through the EQ & AnalyserNode.
  private isSynthesizedSample = false;
  private currentTrackId: string | null = null;
  private virtualDuration = 0;
  private virtualCurrentTime = 0;
  private lastClockTickMs = 0;
  private synthTickTimer: number | null = null;

  constructor(callbacks: AudioEngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.audio = document.createElement('audio');
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';
    // Volume is controlled via Web Audio GainNode once initialized, and mirrored here before init.
    this.audio.volume = this.volume;

    this.bindAudioEvents();
  }

  private bindAudioEvents() {
    this.audio.addEventListener('timeupdate', () => {
      if (!this.isSynthesizedSample) {
        this.callbacks.onTimeUpdate?.(this.audio.currentTime || 0);
      }
    });

    this.audio.addEventListener('loadedmetadata', () => {
      if (
        !this.isSynthesizedSample &&
        Number.isFinite(this.audio.duration) &&
        this.audio.duration > 0
      ) {
        this.callbacks.onDurationChange?.(this.audio.duration);
      }
    });

    this.audio.addEventListener('play', () => {
      if (this.isSynthesizedSample) {
        this.startSynthClock();
      }
      this.callbacks.onPlayStateChange?.(true);
    });

    this.audio.addEventListener('pause', () => {
      this.stopSynthClock();
      this.callbacks.onPlayStateChange?.(false);
    });

    this.audio.addEventListener('ended', () => {
      if (!this.isSynthesizedSample) {
        this.callbacks.onEnded?.();
      }
    });

    this.audio.addEventListener('error', () => {
      this.stopSynthClock();
      this.callbacks.onPlayStateChange?.(false);
      this.callbacks.onError?.('Unable to decode or play this audio file.');
    });
  }

  /**
   * Lazily initializes AudioContext and builds the full 10-band EQ Web Audio graph.
   * Must be called on or after a user gesture for guaranteed audio unlock.
   */
  private ensureAudioGraph() {
    if (this.context) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(this.audio);

    const filters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, index) => {
      const filter = ctx.createBiquadFilter();
      if (index === 0) {
        filter.type = 'lowshelf';
      } else if (index === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.4;
      }
      filter.frequency.value = freq;
      filter.gain.value = this.eqEnabled ? this.eqGains[index] : 0;
      return filter;
    });

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;

    // Route: source -> 10 BiquadFilterNodes -> GainNode -> AnalyserNode -> destination
    let currentNode: AudioNode = source;
    for (const filter of filters) {
      currentNode.connect(filter);
      currentNode = filter;
    }
    currentNode.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);

    // Keep element volume at 1.0 since GainNode now owns master volume/mute cleanly
    this.audio.volume = 1;
    this.audio.muted = false;

    this.context = ctx;
    this.sourceNode = source;
    this.eqFilters = filters;
    this.gainNode = gain;
    this.analyserNode = analyser;
    this.frequencyData = new Uint8Array(
      new ArrayBuffer(analyser.frequencyBinCount)
    );
  }

  private startSynthClock() {
    this.stopSynthClock();
    this.lastClockTickMs = performance.now();
    this.synthTickTimer = window.setInterval(() => {
      if (this.audio.paused) return;
      const now = performance.now();
      const deltaSec = (now - this.lastClockTickMs) / 1000;
      this.lastClockTickMs = now;

      this.virtualCurrentTime += deltaSec;
      if (this.virtualCurrentTime >= this.virtualDuration) {
        this.virtualCurrentTime = this.virtualDuration;
        this.callbacks.onTimeUpdate?.(this.virtualCurrentTime);
        this.stopSynthClock();
        this.audio.pause();
        this.callbacks.onEnded?.();
      } else {
        this.callbacks.onTimeUpdate?.(this.virtualCurrentTime);
      }
    }, 120);
  }

  private stopSynthClock() {
    if (this.synthTickTimer !== null) {
      window.clearInterval(this.synthTickTimer);
      this.synthTickTimer = null;
    }
  }

  public loadTrack(
    track: Track,
    options: { autoplay?: boolean; startTime?: number } = {}
  ) {
    const { autoplay = false, startTime = 0 } = options;
    this.stopSynthClock();

    const isSameTrack = this.currentTrackId === track.id && Boolean(this.audio.src);
    this.currentTrackId = track.id;
    this.isSynthesizedSample = Boolean(track.isSynthesizedSample);
    this.virtualDuration = track.duration;
    this.virtualCurrentTime = Math.max(0, Math.min(track.duration, startTime));

    const srcUrl =
      track.mediaUrl ||
      track.audioUrl ||
      (track.isSynthesizedSample ? getSampleSynthAudioUrl(track.id) : '');

    if (!isSameTrack || this.audio.src !== srcUrl) {
      this.audio.loop = this.isSynthesizedSample;
      this.audio.src = srcUrl;
      this.audio.load();
    }

    if (this.isSynthesizedSample) {
      const loopOffset = this.virtualCurrentTime % SYNTH_LOOP_DURATION_SECONDS;
      const applyOffset = () => {
        try {
          this.audio.currentTime = loopOffset;
        } catch {
          // Ignore seek before metadata ready
        }
      };
      if (this.audio.readyState >= 1) {
        applyOffset();
      } else {
        this.audio.addEventListener('loadedmetadata', applyOffset, { once: true });
      }
      this.callbacks.onTimeUpdate?.(this.virtualCurrentTime);
    } else {
      const targetTime = Math.max(0, startTime);
      const applyOffset = () => {
        try {
          this.audio.currentTime = targetTime;
        } catch {
          // Ignore seek before metadata ready
        }
      };
      if (this.audio.readyState >= 1) {
        applyOffset();
      } else {
        this.audio.addEventListener('loadedmetadata', applyOffset, { once: true });
      }
      this.callbacks.onTimeUpdate?.(targetTime);
    }

    if (autoplay) {
      void this.play();
    }
  }

  public clearTrack() {
    this.stopSynthClock();
    this.currentTrackId = null;
    this.isSynthesizedSample = false;
    this.virtualDuration = 0;
    this.virtualCurrentTime = 0;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.callbacks.onPlayStateChange?.(false);
    this.callbacks.onTimeUpdate?.(0);
  }

  public async play(): Promise<boolean> {
    try {
      this.ensureAudioGraph();
      if (this.context && this.context.state === 'suspended') {
        await this.context.resume();
      }
      if (
        this.isSynthesizedSample &&
        this.virtualCurrentTime >= this.virtualDuration
      ) {
        this.virtualCurrentTime = 0;
        this.audio.currentTime = 0;
      }
      await this.audio.play();
      return true;
    } catch {
      this.callbacks.onPlayStateChange?.(false);
      return false;
    }
  }

  public pause() {
    this.stopSynthClock();
    this.audio.pause();
  }

  public seek(seconds: number) {
    const safeSeconds = Math.max(0, seconds);
    if (this.isSynthesizedSample) {
      this.virtualCurrentTime = Math.min(this.virtualDuration, safeSeconds);
      try {
        this.audio.currentTime =
          this.virtualCurrentTime % SYNTH_LOOP_DURATION_SECONDS;
      } catch {
        // Ignore if not yet ready
      }
      this.callbacks.onTimeUpdate?.(this.virtualCurrentTime);
      return;
    }

    const duration =
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : safeSeconds;
    const clamped = Math.min(duration, safeSeconds);
    try {
      this.audio.currentTime = clamped;
    } catch {
      // Ignore if not yet ready
    }
    this.callbacks.onTimeUpdate?.(clamped);
  }

  public setVolume(volumePercent: number) {
    const normalized = Math.max(0, Math.min(1, volumePercent / 100));
    this.volume = normalized;
    if (this.gainNode && this.context) {
      const target = this.muted ? 0 : normalized;
      this.gainNode.gain.setTargetAtTime(target, this.context.currentTime, 0.015);
    } else {
      this.audio.volume = this.muted ? 0 : normalized;
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gainNode && this.context) {
      const target = muted ? 0 : this.volume;
      this.gainNode.gain.setTargetAtTime(target, this.context.currentTime, 0.015);
    } else {
      this.audio.muted = muted;
    }
  }

  public setEqBands(bands: TenBandGains) {
    this.eqGains = bands.map(clampEqGain) as TenBandGains;
    this.applyEqFilters();
  }

  public setEqBand(index: number, db: number) {
    if (index < 0 || index >= this.eqGains.length) return;
    this.eqGains[index] = clampEqGain(db);
    this.applyEqFilters();
  }

  public setEqEnabled(enabled: boolean) {
    this.eqEnabled = enabled;
    this.applyEqFilters();
  }

  private applyEqFilters() {
    if (!this.context || this.eqFilters.length === 0) return;
    const now = this.context.currentTime;
    this.eqFilters.forEach((filter, idx) => {
      const targetGain = this.eqEnabled ? this.eqGains[idx] : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.018);
    });
  }

  /**
   * Returns 4 normalized frequency band energy levels (0..1) from the live AnalyserNode
   * to drive the 4-bar Now Playing audio indicator.
   */
  public getFourBarLevels(): [number, number, number, number] {
    if (
      !this.analyserNode ||
      !this.frequencyData ||
      this.audio.paused
    ) {
      return [0.22, 0.35, 0.28, 0.2];
    }

    this.analyserNode.getByteFrequencyData(this.frequencyData);
    const len = this.frequencyData.length;
    if (len < 16) return [0.22, 0.35, 0.28, 0.2];

    const avgRange = (start: number, end: number) => {
      let sum = 0;
      const clampedEnd = Math.min(len, end);
      const count = Math.max(1, clampedEnd - start);
      for (let i = start; i < clampedEnd; i++) {
        sum += this.frequencyData![i];
      }
      return sum / count / 255;
    };

    // Map musical sub-bass, low-mid, presence, and air/treble ranges
    const b1 = Math.min(1, Math.max(0.16, avgRange(1, 5) * 1.15));
    const b2 = Math.min(1, Math.max(0.16, avgRange(5, 14) * 1.35));
    const b3 = Math.min(1, Math.max(0.16, avgRange(14, 34) * 1.65));
    const b4 = Math.min(1, Math.max(0.16, avgRange(34, 72) * 2.1));

    return [b1, b2, b3, b4];
  }

  public isSinkSelectionSupported(): boolean {
    return typeof this.audio.setSinkId === 'function';
  }

  public async enumerateOutputDevices(): Promise<AudioOutputDeviceInfo[]> {
    const fallback: AudioOutputDeviceInfo[] = [
      {
        deviceId: 'default',
        label: 'System Default Audio Output',
        isDefault: true,
      },
    ];

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      return fallback;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      if (outputs.length === 0) {
        return fallback;
      }

      const seen = new Set<string>();
      const mapped: AudioOutputDeviceInfo[] = [];
      for (let i = 0; i < outputs.length; i++) {
        const d = outputs[i];
        const id = d.deviceId || `output-${i}`;
        if (seen.has(id)) continue;
        seen.add(id);
        mapped.push({
          deviceId: id,
          label:
            d.label?.trim() ||
            (id === 'default'
              ? 'System Default Audio Output'
              : `Audio Output Device ${mapped.length + 1}`),
          isDefault: id === 'default' || mapped.length === 0,
        });
      }
      return mapped.length > 0 ? mapped : fallback;
    } catch {
      return fallback;
    }
  }

  public async setOutputDevice(deviceId: string): Promise<boolean> {
    if (typeof this.audio.setSinkId !== 'function') {
      return false;
    }
    try {
      await this.audio.setSinkId(deviceId);
      return true;
    } catch {
      return false;
    }
  }

  public destroy() {
    this.stopSynthClock();
    this.audio.pause();
    this.audio.src = '';
    if (this.context && this.context.state !== 'closed') {
      void this.context.close();
    }
    this.context = null;
    this.sourceNode = null;
    this.eqFilters = [];
    this.gainNode = null;
    this.analyserNode = null;
  }
}

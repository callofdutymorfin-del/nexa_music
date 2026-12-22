import { env, pipeline } from '@huggingface/transformers';

// Always download quantized weights on-demand from Hugging Face Hub and cache
// persistently in browser / Electron Cache Storage (never bundled into the app).
env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = 'onnx-community/whisper-small';

export interface WhisperChunk {
  text: string;
  timestamp: [number | null, number | null];
}

export type WhisperWorkerInbound = {
  type: 'transcribe';
  jobId: string;
  audio: Float32Array;
};

export type WhisperWorkerOutbound =
  | {
      type: 'progress';
      jobId: string;
      stage: 'downloading' | 'loading' | 'transcribing';
      percent: number;
      message: string;
    }
  | {
      type: 'complete';
      jobId: string;
      chunks: WhisperChunk[];
      backend: 'webgpu' | 'wasm';
    }
  | {
      type: 'error';
      jobId: string;
      message: string;
    };

type AsrTranscriber = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{
  text?: string;
  chunks?: Array<{
    text?: string;
    timestamp?: [number | null, number | null];
  }>;
}>;

let transcriberPromise: Promise<{
  transcriber: AsrTranscriber;
  backend: 'webgpu' | 'wasm';
}> | null = null;

async function hasWebGpuAdapter(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    };
    if (!nav?.gpu?.requestAdapter) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function createProgressForwarder(jobId: string) {
  const fileProgress = new Map<string, { loaded: number; total: number }>();
  let lastReportedPercent = -1;

  return (event: Record<string, unknown>) => {
    const status = typeof event.status === 'string' ? event.status : '';
    const file = typeof event.file === 'string' ? event.file : 'model';

    if (status === 'progress' || status === 'download' || status === 'done') {
      const loaded = typeof event.loaded === 'number' ? event.loaded : 0;
      const total = typeof event.total === 'number' ? event.total : 0;
      if (total > 0) {
        fileProgress.set(file, {
          loaded: status === 'done' ? total : loaded,
          total,
        });
      }

      let sumLoaded = 0;
      let sumTotal = 0;
      for (const entry of fileProgress.values()) {
        sumLoaded += entry.loaded;
        sumTotal += entry.total;
      }

      const computedPercent =
        sumTotal > 0
          ? Math.min(99, Math.max(1, Math.round((sumLoaded / sumTotal) * 100)))
          : typeof event.progress === 'number'
            ? Math.min(99, Math.max(1, Math.round(event.progress)))
            : 10;

      if (computedPercent !== lastReportedPercent) {
        lastReportedPercent = computedPercent;
        const msg: WhisperWorkerOutbound = {
          type: 'progress',
          jobId,
          stage: 'downloading',
          percent: computedPercent,
          message: `Downloading offline Whisper AI model… ${computedPercent}%`,
        };
        self.postMessage(msg);
      }
    } else if (status === 'ready') {
      const msg: WhisperWorkerOutbound = {
        type: 'progress',
        jobId,
        stage: 'loading',
        percent: 100,
        message: 'Whisper AI model ready. Transcribing offline…',
      };
      self.postMessage(msg);
    }
  };
}

async function getOrLoadTranscriber(jobId: string): Promise<{
  transcriber: AsrTranscriber;
  backend: 'webgpu' | 'wasm';
}> {
  if (transcriberPromise) {
    return transcriberPromise;
  }

  const progress_callback = createProgressForwarder(jobId);

  transcriberPromise = (async () => {
    const useWebGpu = await hasWebGpuAdapter();

    if (useWebGpu) {
      try {
        self.postMessage({
          type: 'progress',
          jobId,
          stage: 'loading',
          percent: 5,
          message: 'Loading Whisper AI (WebGPU)…',
        } satisfies WhisperWorkerOutbound);

        const loaded = (await pipeline(
          'automatic-speech-recognition',
          MODEL_ID,
          {
            device: 'webgpu',
            dtype: {
              encoder_model: 'fp32',
              decoder_model_merged: 'q4',
            },
            progress_callback,
          } as Record<string, unknown>
        )) as unknown as AsrTranscriber;

        return { transcriber: loaded, backend: 'webgpu' as const };
      } catch {
        // Gracefully fall back to quantized WASM CPU backend
      }
    }

    self.postMessage({
      type: 'progress',
      jobId,
      stage: 'loading',
      percent: 5,
      message: 'Loading Whisper AI (CPU WASM)…',
    } satisfies WhisperWorkerOutbound);

    const loaded = (await pipeline(
      'automatic-speech-recognition',
      MODEL_ID,
      {
        device: 'wasm',
        dtype: 'q8',
        progress_callback,
      } as Record<string, unknown>
    )) as unknown as AsrTranscriber;

    return { transcriber: loaded, backend: 'wasm' as const };
  })();

  try {
    return await transcriberPromise;
  } catch (err) {
    transcriberPromise = null;
    throw err;
  }
}

self.addEventListener('message', async (event: MessageEvent<WhisperWorkerInbound>) => {
  const payload = event.data;
  if (!payload || payload.type !== 'transcribe') return;

  const { jobId, audio } = payload;

  try {
    const { transcriber, backend } = await getOrLoadTranscriber(jobId);

    self.postMessage({
      type: 'progress',
      jobId,
      stage: 'transcribing',
      percent: 15,
      message: 'Transcribing vocals offline…',
    } satisfies WhisperWorkerOutbound);

    const totalSeconds = Math.max(1, audio.length / 16000);
    const result = await transcriber(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: 'transcribe',
      chunk_callback: (chunk: { timestamp?: [number | null, number | null] }) => {
        const end = chunk?.timestamp?.[1] ?? chunk?.timestamp?.[0];
        if (typeof end === 'number' && Number.isFinite(end)) {
          const pct = Math.min(
            98,
            Math.max(18, Math.round((end / totalSeconds) * 100))
          );
          self.postMessage({
            type: 'progress',
            jobId,
            stage: 'transcribing',
            percent: pct,
            message: `Transcribing vocals offline… ${pct}%`,
          } satisfies WhisperWorkerOutbound);
        }
      },
    });

    const rawChunks = Array.isArray(result?.chunks) ? result.chunks : [];
    const normalizedChunks: WhisperChunk[] =
      rawChunks.length > 0
        ? rawChunks.map((chunk) => ({
            text: typeof chunk.text === 'string' ? chunk.text : '',
            timestamp: Array.isArray(chunk.timestamp)
              ? [chunk.timestamp[0] ?? null, chunk.timestamp[1] ?? null]
              : [null, null],
          }))
        : result?.text?.trim()
          ? [{ text: result.text.trim(), timestamp: [0, totalSeconds] }]
          : [];

    self.postMessage({
      type: 'complete',
      jobId,
      chunks: normalizedChunks,
      backend,
    } satisfies WhisperWorkerOutbound);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Offline Whisper AI transcription failed.';
    self.postMessage({
      type: 'error',
      jobId,
      message,
    } satisfies WhisperWorkerOutbound);
  }
});

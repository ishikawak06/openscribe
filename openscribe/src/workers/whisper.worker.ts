import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import { MODE_INFO, type TranscriptSegment, type TranscriptionMode } from '../types';

interface TranscribeRequest {
  id: string;
  audio: Float32Array;
  durationSec: number;
  mode: TranscriptionMode;
  language: string;
  translateToEnglish: boolean;
}

let cachedModelId: string | null = null;
let cachedPipeline: AutomaticSpeechRecognitionPipeline | null = null;

async function getTranscriber(
  modelId: string,
  jobId: string,
): Promise<AutomaticSpeechRecognitionPipeline> {
  if (cachedPipeline && cachedModelId === modelId) {
    return cachedPipeline;
  }

  self.postMessage({
    type: 'status',
    id: jobId,
    stage: 'loading',
    progress: 0,
    message: `Memuat model AI (${modelId})...`,
  });

  const transcriber = await pipeline('automatic-speech-recognition', modelId, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
      if (typeof info.progress === 'number') {
        self.postMessage({
          type: 'status',
          id: jobId,
          stage: 'loading',
          progress: Math.round(info.progress),
          message: `Mengunduh model (${info.file ?? 'weights'}): ${Math.round(info.progress)}%`,
        });
      }
    },
  });

  cachedModelId = modelId;
  cachedPipeline = transcriber;
  return transcriber;
}

self.onmessage = async (event: MessageEvent<TranscribeRequest>) => {
  const { id, audio, durationSec, mode, language, translateToEnglish } = event.data;
  const modelId = MODE_INFO[mode].model;

  try {
    const transcriber = await getTranscriber(modelId, id);

    self.postMessage({
      type: 'status',
      id,
      stage: 'transcribing',
      progress: 100,
      message: 'Mentranskripsi audio di browser...',
    });

    const result = await transcriber(audio, {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
      task: translateToEnglish ? 'translate' : 'transcribe',
      ...(language !== 'auto' ? { language } : {}),
    });

    const chunks = Array.isArray(result) ? result[0]?.chunks : result.chunks;
    const rawText = Array.isArray(result) ? result[0]?.text : result.text;

    const segments: TranscriptSegment[] =
      chunks && chunks.length > 0
        ? chunks
            .map((chunk: { timestamp?: [number, number]; text: string }) => ({
              start: chunk.timestamp?.[0] ?? 0,
              end: chunk.timestamp?.[1] ?? durationSec,
              text: chunk.text.trim(),
            }))
            .filter((s: TranscriptSegment) => s.text.length > 0)
        : rawText?.trim()
          ? [{ start: 0, end: durationSec, text: rawText.trim() }]
          : [];

    self.postMessage({
      type: 'done',
      id,
      segments,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      id,
      error: err instanceof Error ? err.message : 'Gagal memproses audio di browser.',
    });
  }
};

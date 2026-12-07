const TARGET_SAMPLE_RATE = 16000;

/**
 * Decodes an audio/video File or Blob into a 16 kHz mono Float32Array for Whisper.
 */
export async function decodeAudioTo16kMono(
  file: Blob,
): Promise<{ audio: Float32Array; durationSec: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const durationSec = decoded.duration;

    // Resample and downmix to 16kHz mono via OfflineAudioContext when needed
    const frameCount = Math.ceil(durationSec * TARGET_SAMPLE_RATE);
    const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    return {
      audio: rendered.getChannelData(0),
      durationSec,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export type AudioOutputProfile = 'wav-pcm' | 'wav-mono-22050';

export interface AudioConvertOptions {
  profile: AudioOutputProfile;
  normalize: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  trimStartSec: number;
  trimEndSec: number;
}

export interface DecodedAudioSummary {
  buffer: AudioBuffer;
  duration: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
}

export async function decodeAudioFile(file: File): Promise<DecodedAudioSummary> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('Web Audio API is not supported in this browser.');

  const arrayBuffer = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(arrayBuffer);
    const peaks = computeWaveformPeaks(buffer, 180);
    return {
      buffer,
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      channels: buffer.numberOfChannels,
      peaks,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function computeWaveformPeaks(buffer: AudioBuffer, bars = 160): number[] {
  const ch0 = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch0.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(ch0.length, start + blockSize);
    let max = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(ch0[j]);
      if (a > max) max = a;
    }
    peaks.push(max);
  }
  return peaks;
}

function resampleLinear(input: Float32Array, srcRate: number, dstRate: number): Float32Array {
  if (srcRate === dstRate) return input.slice();
  const ratio = srcRate / dstRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[idx + 1] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/**
 * Encodes planar float32 channels into a standard 16-bit PCM RIFF WAV byte buffer.
 */
export function encodePcm16Wav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const numChannels = channels.length;
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

export function convertAudioBufferToWav(
  source: AudioBuffer,
  options: AudioConvertOptions,
): { bytes: Uint8Array; sampleRate: number; channels: number; duration: number; peakDb: number } {
  const srcRate = source.sampleRate;
  const startSample = Math.max(0, Math.min(source.length - 1, Math.floor(options.trimStartSec * srcRate)));
  const rawEnd =
    options.trimEndSec > options.trimStartSec
      ? Math.floor(options.trimEndSec * srcRate)
      : source.length;
  const endSample = Math.max(startSample + 1, Math.min(source.length, rawEnd));

  // Slice channels
  let working: Float32Array[] = [];
  if (options.profile === 'wav-mono-22050') {
    const len = endSample - startSample;
    const mono = new Float32Array(len);
    const numCh = source.numberOfChannels;
    for (let ch = 0; ch < numCh; ch++) {
      const data = source.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        mono[i] += data[startSample + i] / numCh;
      }
    }
    working = [resampleLinear(mono, srcRate, 22050)];
  } else {
    for (let ch = 0; ch < source.numberOfChannels; ch++) {
      working.push(source.getChannelData(ch).slice(startSample, endSample));
    }
  }

  const targetRate = options.profile === 'wav-mono-22050' ? 22050 : srcRate;

  // Peak detection + optional normalize to -0.5 dBFS (0.944)
  let peak = 0;
  for (const ch of working) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }

  if (options.normalize && peak > 1e-6) {
    const targetPeak = 0.944;
    const gain = targetPeak / peak;
    for (const ch of working) {
      for (let i = 0; i < ch.length; i++) {
        ch[i] *= gain;
      }
    }
    peak = targetPeak;
  }

  // Apply linear fade-in / fade-out
  const frameLen = working[0]?.length ?? 0;
  const fadeInFrames = Math.min(frameLen, Math.floor(Math.max(0, options.fadeInSec) * targetRate));
  const fadeOutFrames = Math.min(frameLen, Math.floor(Math.max(0, options.fadeOutSec) * targetRate));

  if (fadeInFrames > 0) {
    for (const ch of working) {
      for (let i = 0; i < fadeInFrames; i++) {
        ch[i] *= i / fadeInFrames;
      }
    }
  }
  if (fadeOutFrames > 0) {
    for (const ch of working) {
      for (let i = 0; i < fadeOutFrames; i++) {
        const idx = frameLen - 1 - i;
        ch[idx] *= i / fadeOutFrames;
      }
    }
  }

  const bytes = encodePcm16Wav(working, targetRate);
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : -96;

  return {
    bytes,
    sampleRate: targetRate,
    channels: working.length,
    duration: frameLen / targetRate,
    peakDb,
  };
}

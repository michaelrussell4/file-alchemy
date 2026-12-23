import { useEffect, useRef, useState } from 'react';
import { Download, Music, Upload } from 'lucide-react';
import {
  convertAudioBufferToWav,
  decodeAudioFile,
  type AudioOutputProfile,
  type DecodedAudioSummary,
} from '../converters/audio';
import { getBaseName } from '../utils/detectFormat';
import { downloadBytes, formatBytes } from '../utils/download';

interface AudioStudioProps {
  initialFile?: File | null;
  onConsumedInitial?: () => void;
}

export function AudioStudio({ initialFile, onConsumedInitial }: AudioStudioProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [decoded, setDecoded] = useState<DecodedAudioSummary | null>(null);
  const [fileName, setFileName] = useState('audio');
  const [profile, setProfile] = useState<AudioOutputProfile>('wav-pcm');
  const [normalize, setNormalize] = useState(true);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outputStats, setOutputStats] = useState<{ bytes: number; rate: number; ch: number; peakDb: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAudio = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const summary = await decodeAudioFile(file);
      setDecoded(summary);
      setFileName(getBaseName(file.name) || 'audio');
      setTrimStartSec(0);
      setTrimEndSec(Number(summary.duration.toFixed(2)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decode audio file in this browser.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialFile) {
      void loadAudio(initialFile).finally(() => onConsumedInitial?.());
    }
  }, [initialFile]);

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle center line
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const startFrac = decoded.duration > 0 ? trimStartSec / decoded.duration : 0;
    const endFrac = decoded.duration > 0 ? trimEndSec / decoded.duration : 1;

    const barW = w / decoded.peaks.length;
    decoded.peaks.forEach((peak, idx) => {
      const frac = idx / decoded.peaks.length;
      const inside = frac >= startFrac && frac <= endFrac;
      ctx.fillStyle = inside ? '#F97316' : 'rgba(148,163,184,0.3)';
      const barH = Math.max(3, peak * (h - 20));
      ctx.fillRect(idx * barW + 1, (h - barH) / 2, Math.max(1.5, barW - 2), barH);
    });
  }, [decoded, trimStartSec, trimEndSec]);

  useEffect(() => {
    if (!decoded) {
      setOutputStats(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }
    const out = convertAudioBufferToWav(decoded.buffer, {
      profile,
      normalize,
      fadeInSec,
      fadeOutSec,
      trimStartSec,
      trimEndSec,
    });
    const copy = new Uint8Array(out.bytes.byteLength);
    copy.set(out.bytes);
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setOutputStats({
      bytes: out.bytes.byteLength,
      rate: out.sampleRate,
      ch: out.channels,
      peakDb: out.peakDb,
    });
  }, [decoded, profile, normalize, fadeInSec, fadeOutSec, trimStartSec, trimEndSec]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  const handleDownload = () => {
    if (!decoded) return;
    const out = convertAudioBufferToWav(decoded.buffer, {
      profile,
      normalize,
      fadeInSec,
      fadeOutSec,
      trimStartSec,
      trimEndSec,
    });
    const suffix = profile === 'wav-mono-22050' ? '-mono-22k' : '-pcm16';
    downloadBytes(out.bytes, `${fileName}${suffix}.wav`, 'audio/wav');
  };

  return (
    <div className="space-y-5">
      <div className="lab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'rgba(249, 115, 22, 0.14)', color: '#F97316' }}
          >
            <Music className="w-3.5 h-3.5" />
            Audio Studio
          </span>
          {decoded && (
            <span className="text-xs text-[var(--text-muted)] mono">
              {decoded.duration.toFixed(2)}s · {decoded.sampleRate.toLocaleString()} Hz · {decoded.channels}ch
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadAudio(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Load Audio
          </button>
          <button
            type="button"
            disabled={!decoded || busy}
            onClick={handleDownload}
            className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download WAV
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3 text-xs">
          {error}
        </div>
      )}

      {!decoded ? (
        <div
          onClick={() => fileRef.current?.click()}
          className="lab-card p-12 text-center border-2 border-dashed border-[var(--border-strong)] hover:border-[#F97316] cursor-pointer space-y-2"
        >
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[rgba(249,115,22,0.14)] text-[#F97316] flex items-center justify-center">
            <Music className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold">
            {busy ? 'Decoding audio…' : 'Drop or click to load WAV, MP3, OGG, M4A, or FLAC'}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Decoded locally via Web Audio API and exported to clean 16-bit PCM WAV.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls */}
          <section className="lab-card p-5 lg:col-span-4 space-y-4">
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Export Profile
              </h2>
              <button
                type="button"
                onClick={() => setProfile('wav-pcm')}
                className={`w-full p-3 rounded-xl border text-left cursor-pointer ${
                  profile === 'wav-pcm'
                    ? 'border-[#F97316] bg-[rgba(249,115,22,0.1)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60'
                }`}
              >
                <div className="text-sm font-semibold">16-bit PCM WAV (Original)</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {decoded.sampleRate.toLocaleString()} Hz · {decoded.channels} channel{decoded.channels > 1 ? 's' : ''}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setProfile('wav-mono-22050')}
                className={`w-full p-3 rounded-xl border text-left cursor-pointer ${
                  profile === 'wav-mono-22050'
                    ? 'border-[#F97316] bg-[rgba(249,115,22,0.1)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60'
                }`}
              >
                <div className="text-sm font-semibold">Voice Mono 22,050 Hz</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Downmixed &amp; resampled · compact speech WAV
                </div>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={normalize}
                onChange={(e) => setNormalize(e.target.checked)}
              />
              Peak Normalize (-0.5 dBFS)
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="trim-start" className="text-xs text-[var(--text-secondary)]">Trim Start (s)</label>
                <input
                  id="trim-start"
                  type="number"
                  min={0}
                  max={Math.max(0, trimEndSec - 0.1)}
                  step={0.1}
                  value={trimStartSec}
                  onChange={(e) => setTrimStartSec(Math.max(0, Number(e.target.value)))}
                  className="lab-input w-full mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="trim-end" className="text-xs text-[var(--text-secondary)]">Trim End (s)</label>
                <input
                  id="trim-end"
                  type="number"
                  min={Math.min(decoded.duration, trimStartSec + 0.1)}
                  max={Number(decoded.duration.toFixed(2))}
                  step={0.1}
                  value={trimEndSec}
                  onChange={(e) => setTrimEndSec(Math.min(decoded.duration, Number(e.target.value)))}
                  className="lab-input w-full mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="fade-in" className="text-xs text-[var(--text-secondary)]">Fade In (s)</label>
                <input
                  id="fade-in"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={fadeInSec}
                  onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value)))}
                  className="lab-input w-full mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="fade-out" className="text-xs text-[var(--text-secondary)]">Fade Out (s)</label>
                <input
                  id="fade-out"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={fadeOutSec}
                  onChange={(e) => setFadeOutSec(Math.max(0, Number(e.target.value)))}
                  className="lab-input w-full mono text-xs"
                />
              </div>
            </div>

            {outputStats && (
              <div className="lab-subtle rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Output WAV</span>
                  <span className="mono font-semibold">{formatBytes(outputStats.bytes)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Sample rate</span>
                  <span className="mono">{outputStats.rate.toLocaleString()} Hz · {outputStats.ch}ch</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Peak level</span>
                  <span className="mono">{outputStats.peakDb.toFixed(1)} dBFS</span>
                </div>
              </div>
            )}
          </section>

          {/* Waveform + Player */}
          <section className="lab-card p-5 lg:col-span-8 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Waveform Preview</h3>
                <span className="text-xs text-[var(--text-muted)] mono">
                  {trimStartSec.toFixed(2)}s → {trimEndSec.toFixed(2)}s
                </span>
              </div>
              <div className="lab-subtle rounded-xl p-4">
                <canvas
                  ref={canvasRef}
                  width={760}
                  height={160}
                  className="w-full h-40 block"
                />
              </div>
            </div>

            {previewUrl && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  Processed Preview
                </span>
                <audio controls src={previewUrl} className="w-full" />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

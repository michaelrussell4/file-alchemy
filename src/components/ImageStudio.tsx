import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, Upload } from 'lucide-react';
import {
  convertImage,
  loadImageFromFile,
  renderIcoPreviewUrls,
  type ImageConvertResult,
  type ImageOutputFormat,
  type LoadedImageInfo,
} from '../converters/images';
import { getBaseName } from '../utils/detectFormat';
import { copyToClipboard, downloadBytes, formatBytes } from '../utils/download';

interface ImageStudioProps {
  initialFile?: File | null;
  onConsumedInitial?: () => void;
}

const TARGETS: { id: ImageOutputFormat; label: string; desc: string }[] = [
  { id: 'png', label: 'PNG', desc: 'Lossless alpha' },
  { id: 'jpeg', label: 'JPEG', desc: 'Compact photo' },
  { id: 'webp', label: 'WebP', desc: 'Modern web' },
  { id: 'ico', label: 'Multi-size .ico', desc: '16 / 32 / 48px' },
  { id: 'base64', label: 'Base64 URI', desc: 'Copyable inline' },
];

export function ImageStudio({ initialFile, onConsumedInitial }: ImageStudioProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<LoadedImageInfo | null>(null);
  const [fileName, setFileName] = useState('image');
  const [origSize, setOrigSize] = useState(0);
  const [target, setTarget] = useState<ImageOutputFormat>('webp');
  const [quality, setQuality] = useState(0.9);
  const [bgFill, setBgFill] = useState('#FFFFFF');
  const [result, setResult] = useState<ImageConvertResult | null>(null);
  const [icoPreviews, setIcoPreviews] = useState<{ size: number; url: string }[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    if (loaded?.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
    try {
      const info = await loadImageFromFile(file);
      setLoaded(info);
      setFileName(getBaseName(file.name) || 'image');
      setOrigSize(file.size);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  useEffect(() => {
    if (initialFile) {
      void handleFile(initialFile).finally(() => onConsumedInitial?.());
    }
  }, [initialFile]);

  useEffect(() => {
    return () => {
      if (loaded?.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
    };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) {
      setResult(null);
      setIcoPreviews([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await convertImage(loaded.img, { target, quality, bgFill });
        if (cancelled) return;
        setResult(res);
        if (target === 'ico') {
          const frames = await renderIcoPreviewUrls(loaded.img, [16, 32, 48]);
          if (!cancelled) setIcoPreviews(frames.map((f) => ({ size: f.size, url: f.url })));
        } else {
          setIcoPreviews([]);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Conversion failed.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded, target, quality, bgFill]);

  const handleDownload = () => {
    if (!result?.bytes) return;
    downloadBytes(result.bytes, `${fileName}.${result.extension}`, result.mime);
  };

  const handleCopyUri = async () => {
    if (!result?.dataUrl) return;
    if (await copyToClipboard(result.dataUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const createDemoSvg = async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="256" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#14B8A6"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="56" fill="url(#g)"/>
  <path d="M100 56h56M108 56v46l-44 76a16 16 0 0 0 14 24h100a16 16 0 0 0 14-24l-44-76V56" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M88 156h80l17 29a6 6 0 0 1-5 9H76a6 6 0 0 1-5-9l17-29Z" fill="#5EEAD4"/>
</svg>`;
    const file = new File([svg], 'alchemy-sample.svg', { type: 'image/svg+xml' });
    await handleFile(file);
  };

  return (
    <div className="space-y-5">
      <div className="lab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'rgba(217, 70, 239, 0.14)', color: '#D946EF' }}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Images &amp; Icons
          </span>
          {loaded && (
            <span className="text-xs text-[var(--text-muted)] mono">
              {loaded.width} × {loaded.height}px · {formatBytes(origSize)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/bmp,image/svg+xml,.png,.jpg,.jpeg,.webp,.bmp,.svg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => void createDemoSvg()}
            className="lab-btn-ghost px-3 py-1.5 text-xs cursor-pointer"
          >
            Try Sample SVG
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Load Image
          </button>
          {target === 'base64' ? (
            <button
              type="button"
              disabled={!result?.dataUrl}
              onClick={() => void handleCopyUri()}
              className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied URI' : 'Copy Data URI'}
            </button>
          ) : (
            <button
              type="button"
              disabled={!result?.bytes}
              onClick={handleDownload}
              className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download .{result?.extension ?? target}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls */}
        <section className="lab-card p-5 lg:col-span-4 space-y-5">
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Output Format
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {TARGETS.map((t) => {
                const active = target === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTarget(t.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      active
                        ? 'border-[#D946EF] bg-[rgba(217,70,239,0.1)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="text-sm font-semibold">{t.label}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">{t.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {(target === 'jpeg' || target === 'webp') && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="img-quality" className="font-medium text-[var(--text-secondary)]">
                  Compression Quality
                </label>
                <span className="mono font-semibold">{Math.round(quality * 100)}%</span>
              </div>
              <input
                id="img-quality"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}

          {target === 'jpeg' && (
            <div className="space-y-1.5">
              <label htmlFor="jpeg-bg" className="text-xs font-medium text-[var(--text-secondary)] block">
                Background Fill (for transparent images)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="jpeg-bg"
                  type="color"
                  value={bgFill}
                  onChange={(e) => setBgFill(e.target.value)}
                  className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={bgFill}
                  onChange={(e) => setBgFill(e.target.value)}
                  className="lab-input mono text-xs flex-1"
                />
                {['#FFFFFF', '#0F172A', '#4F46E5'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Set fill ${c}`}
                    onClick={() => setBgFill(c)}
                    className="w-6 h-6 rounded-md border border-[var(--border-strong)] cursor-pointer"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          {result?.bytes && (
            <div className="lab-subtle rounded-xl p-3 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Output size</span>
                <span className="mono font-semibold">{formatBytes(result.bytes.byteLength)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Dimensions</span>
                <span className="mono">
                  {target === 'ico' ? '16, 32, 48 px' : `${result.width} × ${result.height} px`}
                </span>
              </div>
              {origSize > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Delta vs source</span>
                  <span
                    className={`mono font-semibold ${
                      result.bytes.byteLength <= origSize ? 'text-[#0D9488]' : 'text-[#F97316]'
                    }`}
                  >
                    {result.bytes.byteLength <= origSize ? '' : '+'}
                    {Math.round(((result.bytes.byteLength - origSize) / origSize) * 100)}%
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Preview */}
        <section className="lab-card p-5 lg:col-span-8 flex flex-col gap-4">
          {!loaded ? (
            <div
              onClick={() => fileRef.current?.click()}
              className="flex-1 min-h-[320px] rounded-2xl border-2 border-dashed border-[var(--border-strong)] hover:border-[#D946EF] flex flex-col items-center justify-center gap-3 cursor-pointer p-8 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-[rgba(217,70,239,0.14)] text-[#D946EF] flex items-center justify-center">
                <ImageIcon className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold">Drop or click to load PNG, JPEG, WebP, BMP, or SVG</p>
              <p className="text-xs text-[var(--text-muted)]">
                Or click &ldquo;Try Sample SVG&rdquo; above to preview multi-size .ico favicon generation.
              </p>
            </div>
          ) : target === 'ico' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Multi-size Windows Favicon Bundle (.ico)</h3>
                <span className="text-xs text-[var(--text-muted)] mono">ICONDIR · 3 PNG frames</span>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {icoPreviews.map((f) => (
                  <div
                    key={f.size}
                    className="rounded-xl border border-[var(--border-subtle)] p-6 flex flex-col items-center justify-center gap-3"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, rgba(148,163,184,0.15) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.15) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.15) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.15) 75%)',
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                    }}
                  >
                    <img
                      src={f.url}
                      alt={`${f.size}x${f.size} icon preview`}
                      width={f.size}
                      height={f.size}
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <span className="text-xs mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      {f.size} × {f.size}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : target === 'base64' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Base64 Data URI</h3>
                <span className="text-xs text-[var(--text-muted)] mono">
                  {(result?.dataUrl?.length ?? 0).toLocaleString()} chars
                </span>
              </div>
              <textarea
                readOnly
                aria-label="Base64 Data URI"
                value={result?.dataUrl ?? ''}
                className="lab-input mono text-[11px] leading-relaxed w-full min-h-[260px] break-all"
              />
            </div>
          ) : (
            <div
              className="flex-1 min-h-[320px] rounded-xl border border-[var(--border-subtle)] flex items-center justify-center p-6 overflow-hidden"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
              }}
            >
              {result?.dataUrl && (
                <img
                  src={result.dataUrl}
                  alt="Converted preview"
                  className="max-h-[420px] max-w-full rounded-lg shadow-md object-contain"
                />
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

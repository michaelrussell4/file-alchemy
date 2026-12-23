import { useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  Image as ImageIcon,
  Music,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { FAMILY_META, type FormatFamily } from '../utils/detectFormat';

interface DropzoneProps {
  onFilesDropped: (files: File[]) => void;
  onSelectFamily: (family: FormatFamily) => void;
}

const FAMILY_ORDER: FormatFamily[] = ['docs', 'data', 'images', 'audio', 'archives'];

function FamilyIcon({ family, className }: { family: FormatFamily; className?: string }) {
  switch (family) {
    case 'docs':
      return <BookOpen className={className} />;
    case 'data':
      return <FileSpreadsheet className={className} />;
    case 'images':
      return <ImageIcon className={className} />;
    case 'audio':
      return <Music className={className} />;
    case 'archives':
      return <Archive className={className} />;
  }
}

export function Dropzone({ onFilesDropped, onSelectFamily }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFilesDropped(files);
  };

  return (
    <div className="space-y-8">
      {/* Hero + Smart Universal Dropzone */}
      <section className="lab-card p-6 sm:p-10 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #4F46E5, #14B8A6 60%, transparent)' }}
        />

        <div className="max-w-3xl mx-auto text-center space-y-4 relative">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>100% Client-Side · Zero Uploads · Files Never Leave Your Browser</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
            Transmute any file into the{' '}
            <span className="bg-gradient-to-r from-[#4F46E5] to-[#14B8A6] bg-clip-text text-transparent">
              exact format you need
            </span>
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl mx-auto">
            Drop documents, EPUB manuscripts, spreadsheets, data files, images, audio tracks, or ZIP archives.
            File Alchemy detects the format automatically and routes straight to its conversion studio.
          </p>
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-8 max-w-3xl mx-auto rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition-all duration-150 ${
            isDragging
              ? 'border-[#4F46E5] bg-[rgba(79,70,229,0.08)] scale-[1.01]'
              : 'border-[var(--border-strong)] hover:border-[#4F46E5] bg-[var(--bg-subtle)]/60'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length > 0) onFilesDropped(files);
              e.target.value = '';
            }}
          />

          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#14B8A6] text-white flex items-center justify-center shadow-lg shadow-indigo-500/20 mb-4">
            {isDragging ? <FlaskConical className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
          </div>
          <p className="text-base sm:text-lg font-semibold">
            {isDragging ? 'Release to auto-detect & open studio' : 'Drop any supported file here, or click to browse'}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1.5">
            Drop multiple files to pack a ZIP archive automatically · Supports MD, DOCX, HTML, CSV, JSON, YAML, XML, XLSX, PNG, SVG, WebP, WAV, MP3, ZIP &amp; more
          </p>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {FAMILY_ORDER.map((id) => {
              const fam = FAMILY_META[id];
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                  style={{ backgroundColor: fam.bgTint, color: fam.color }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: fam.color }} />
                  {fam.shortLabel}
                </span>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bento-Style Format Matrix */}
      <section aria-label="Format Conversion Matrix" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Format Matrix · 5 Dedicated Engines
          </h2>
          <span className="text-xs text-[var(--text-muted)]">Click any card to launch directly</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {FAMILY_ORDER.map((id, idx) => {
            const fam = FAMILY_META[id];
            const spanClass = idx < 2 ? 'lg:col-span-3' : 'lg:col-span-2';
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectFamily(id)}
                className={`lab-card ${spanClass} p-5 text-left group cursor-pointer transition-all hover:-translate-y-0.5 hover:border-[var(--border-strong)] flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-semibold"
                      style={{ backgroundColor: fam.bgTint, color: fam.color }}
                    >
                      <FamilyIcon family={id} className="w-3.5 h-3.5" />
                      {fam.shortLabel}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:translate-x-1 transition-transform" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">{fam.label}</h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {fam.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5 text-[11px]">
                  {fam.outputs.map((out) => (
                    <span
                      key={out}
                      className="px-2 py-0.5 rounded-md font-medium mono bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                    >
                      {out}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

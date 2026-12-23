import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Eye,
  FileCode2,
  FileText,
  Palette,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  buildQuickPdf,
  buildStandaloneHtml,
  docFileToMarkdown,
  markdownToPlainText,
} from '../converters/docs';
import {
  buildEpub3,
  getTypographyCss,
  splitMarkdownIntoChapters,
  type EpubMetadata,
  type TypographyPreset,
} from '../converters/epubBuilder';
import { detectFormat, getBaseName, type DocFormat } from '../utils/detectFormat';
import { downloadBytes, downloadText } from '../utils/download';

const SAMPLE_MANUSCRIPT = `# Prologue: Inside the Lab

Every modern file format is a container for thought. **File Alchemy** transforms manuscripts, notes, and Word documents directly inside your browser — no cloud uploads, no waiting rooms.

> "Precision in tooling creates freedom in craft."

## Chapter 1: Structured Writing

Write in clean Markdown using headings to define chapter boundaries. Each level-1 (\`#\`) or level-2 (\`##\`) heading splits cleanly into its own XHTML chapter inside the exported **EPUB3** package.

- Automatic \`META-INF/container.xml\` and \`OEBPS/content.opf\`
- Valid \`OEBPS/nav.xhtml\` table of contents
- Uncompressed \`mimetype\` stored first at byte offset 0

## Chapter 2: Typography & Formats

| Preset | Best For | Feel |
| --- | --- | --- |
| Classic Serif | Fiction & essays | Timeless book page |
| Modern Sans | Handbooks & guides | Crisp UI clarity |
| Editorial Mono | Tech specs & zines | Lab notebook precision |

\`\`\`text
Input:  .md | .html | .txt | .docx
Output: .epub | .pdf | Print | .html | .md | .txt
\`\`\`
`;

const COVER_PALETTES = [
  { id: 'indigo-mint', label: 'Indigo Lab', bg1: '#1E1B4B', bg2: '#0F766E', accent: '#5EEAD4' },
  { id: 'obsidian', label: 'Obsidian', bg1: '#0F1016', bg2: '#312E81', accent: '#A5B4FC' },
  { id: 'cobalt-cyan', label: 'Cobalt', bg1: '#0C4A6E', bg2: '#0284C7', accent: '#BAE6FD' },
  { id: 'plum-fuchsia', label: 'Alchemical', bg1: '#3B0764', bg2: '#86198F', accent: '#F5D0FE' },
];

function drawTypographicCover(
  canvas: HTMLCanvasElement,
  metadata: EpubMetadata,
  palette: (typeof COVER_PALETTES)[number],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette.bg1);
  grad.addColorStop(1, palette.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Geometric accent rings
  ctx.save();
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 2;
  for (let r = 90; r <= 270; r += 60) {
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.16, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Outer hairline frame
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, w - 64, h - 64);
  ctx.globalAlpha = 1;

  // Top label
  ctx.fillStyle = palette.accent;
  ctx.font = '600 18px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FILE ALCHEMY EDITION', 62, 92);

  // Accent bar
  ctx.fillStyle = palette.accent;
  ctx.fillRect(62, 112, 72, 4);

  // Wrapped Title
  const title = metadata.title.trim() || 'Untitled Book';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 48px Georgia, "Palatino Linotype", serif';
  const words = title.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  const maxW = w - 124;
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxW) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  let ty = 260;
  lines.slice(0, 6).forEach((line) => {
    ctx.fillText(line, 62, ty);
    ty += 60;
  });

  // Author footer
  ctx.fillStyle = palette.accent;
  ctx.font = '500 22px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(metadata.author.trim() || 'Unknown Author', 62, h - 106);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '400 14px ui-monospace, Menlo, monospace';
  ctx.fillText((metadata.language || 'en').toUpperCase(), 62, h - 72);
}

interface DocsStudioProps {
  initialFile?: File | null;
  onConsumedInitial?: () => void;
}

export function DocsStudio({ initialFile, onConsumedInitial }: DocsStudioProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const coverCanvasRef = useRef<HTMLCanvasElement>(null);
  const [markdown, setMarkdown] = useState(SAMPLE_MANUSCRIPT);
  const [baseName, setBaseName] = useState('file-alchemy-handbook');
  const [metadata, setMetadata] = useState<EpubMetadata>({
    title: 'Inside the Alchemical Lab',
    author: 'File Alchemy Studio',
    language: 'en',
    identifier: `urn:uuid:${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'fa-demo-0001'}`,
  });
  const [preset, setPreset] = useState<TypographyPreset>('classic-serif');
  const [paletteId, setPaletteId] = useState(COVER_PALETTES[0].id);
  const [includeCover, setIncludeCover] = useState(true);
  const [rightTab, setRightTab] = useState<'reader' | 'cover' | 'metadata'>('reader');
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const palette = COVER_PALETTES.find((p) => p.id === paletteId) ?? COVER_PALETTES[0];

  const chapters = useMemo(
    () => splitMarkdownIntoChapters(markdown, metadata.title || 'Chapter 1'),
    [markdown, metadata.title],
  );

  const safeChapterIdx = Math.min(activeChapterIdx, Math.max(0, chapters.length - 1));
  const currentChapter = chapters[safeChapterIdx];

  const readerSrcDoc = useMemo(() => {
    const css = getTypographyCss(preset);
    const body = currentChapter?.html ?? '<p></p>';
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css}
      body { background: #fdfdfd; margin: 1.75rem 2rem; font-size: 15px; }
    </style></head><body>${body}</body></html>`;
  }, [preset, currentChapter]);

  // Redraw cover canvas whenever metadata/palette changes or canvas mounts
  useEffect(() => {
    if (coverCanvasRef.current) {
      drawTypographicCover(coverCanvasRef.current, metadata, palette);
    }
  }, [metadata, palette, rightTab]);

  const loadFile = async (file: File) => {
    setStatus(null);
    const det = detectFormat(file);
    const fmt = (det.family === 'docs' ? det.format : 'txt') as DocFormat;
    try {
      const md = await docFileToMarkdown(file, fmt);
      const name = getBaseName(file.name) || 'document';
      setBaseName(name);
      setMarkdown(md);
      setActiveChapterIdx(0);
      setMetadata((m) => ({
        ...m,
        title: name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      }));
      setStatus(`Loaded ${file.name} (${fmt.toUpperCase()})`);
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : 'Unable to parse file.'}`);
    }
  };

  useEffect(() => {
    if (initialFile) {
      void loadFile(initialFile).finally(() => onConsumedInitial?.());
    }
  }, [initialFile]);

  const getCoverPng = async (): Promise<Uint8Array | undefined> => {
    if (!includeCover) return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 900;
    drawTypographicCover(canvas, metadata, palette);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return undefined;
    return new Uint8Array(await blob.arrayBuffer());
  };

  const handleExportEpub = async () => {
    setBusy(true);
    setStatus('Building EPUB3 package…');
    try {
      const coverPng = await getCoverPng();
      const bytes = await buildEpub3({ metadata, preset, chapters, coverPng });
      downloadBytes(bytes, `${baseName || 'book'}.epub`, 'application/epub+zip');
      setStatus(`Exported ${baseName || 'book'}.epub (${chapters.length} chapters, ${(bytes.byteLength / 1024).toFixed(1)} KB)`);
    } catch (err) {
      setStatus(`EPUB error: ${err instanceof Error ? err.message : 'Build failed.'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    setBusy(true);
    setStatus('Rendering PDF…');
    try {
      const bytes = await buildQuickPdf(markdown, metadata);
      downloadBytes(bytes, `${baseName || 'document'}.pdf`, 'application/pdf');
      setStatus(`Exported ${baseName || 'document'}.pdf (${(bytes.byteLength / 1024).toFixed(1)} KB)`);
    } catch (err) {
      setStatus(`PDF error: ${err instanceof Error ? err.message : 'Build failed.'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportHtml = () => {
    const html = buildStandaloneHtml(markdown, metadata, preset);
    downloadText(html, `${baseName || 'document'}.html`, 'text/html;charset=utf-8');
    setStatus(`Exported ${baseName || 'document'}.html`);
  };

  const handleExportMd = () => {
    downloadText(markdown, `${baseName || 'document'}.md`, 'text/markdown;charset=utf-8');
    setStatus(`Exported ${baseName || 'document'}.md`);
  };

  const handleExportTxt = () => {
    downloadText(markdownToPlainText(markdown), `${baseName || 'document'}.txt`, 'text/plain;charset=utf-8');
    setStatus(`Exported ${baseName || 'document'}.txt`);
  };

  const wordCount = useMemo(() => {
    const trimmed = markdown.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [markdown]);

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="lab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'rgba(79, 70, 229, 0.14)', color: '#4F46E5' }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Documents &amp; Ebooks
          </span>
          <span className="text-xs text-[var(--text-muted)] mono">
            {chapters.length} ch · {wordCount.toLocaleString()} words
          </span>
          {status && <span className="text-xs text-[#0D9488] font-medium">{status}</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.html,.htm,.txt,.docx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="lab-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            HTML
          </button>
          <button
            type="button"
            onClick={handleExportMd}
            className="lab-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            MD
          </button>
          <button
            type="button"
            onClick={handleExportTxt}
            className="lab-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            TXT
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Book
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportPdf()}
            className="lab-btn-mint inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportEpub()}
            className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            EPUB3
          </button>
        </div>
      </div>

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Editor */}
        <section className="lab-card p-4 lg:col-span-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="docs-editor" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Markdown Source (Splits EPUB on # / ##)
            </label>
            <select
              aria-label="Typography preset"
              value={preset}
              onChange={(e) => setPreset(e.target.value as TypographyPreset)}
              className="lab-input text-xs py-1 px-2.5"
            >
              <option value="classic-serif">Classic Serif</option>
              <option value="modern-sans">Modern Sans</option>
              <option value="editorial-mono">Editorial Mono</option>
            </select>
          </div>
          <textarea
            id="docs-editor"
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            spellCheck={false}
            placeholder="Write or paste Markdown here..."
            className="lab-input mono text-xs leading-relaxed min-h-[470px] w-full resize-y flex-1"
          />
        </section>

        {/* Preview / Cover / Metadata */}
        <section className="lab-card p-4 lg:col-span-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-subtle)]">
              <button
                type="button"
                onClick={() => setRightTab('reader')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  rightTab === 'reader' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                E-Reader
              </button>
              <button
                type="button"
                onClick={() => setRightTab('cover')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  rightTab === 'cover' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                Cover
              </button>
              <button
                type="button"
                onClick={() => setRightTab('metadata')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  rightTab === 'metadata' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Metadata
              </button>
            </div>

            {rightTab === 'reader' && chapters.length > 1 && (
              <select
                aria-label="Preview chapter"
                value={safeChapterIdx}
                onChange={(e) => setActiveChapterIdx(Number(e.target.value))}
                className="lab-input text-xs py-1 px-2 max-w-[200px]"
              >
                {chapters.map((ch, idx) => (
                  <option key={ch.id} value={idx}>
                    {idx + 1}. {ch.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {rightTab === 'reader' && (
            <div className="flex-1 flex flex-col gap-2">
              <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white flex-1 min-h-[430px] shadow-inner">
                <iframe
                  title="E-Reader Live Preview"
                  sandbox=""
                  srcDoc={readerSrcDoc}
                  className="w-full h-full min-h-[430px] border-0"
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] flex justify-between">
                <span>Sandboxed EPUB3 chapter preview ({preset})</span>
                <span>
                  Chapter {safeChapterIdx + 1} of {chapters.length}
                </span>
              </p>
            </div>
          )}

          {rightTab === 'cover' && (
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 p-2">
              <canvas
                ref={coverCanvasRef}
                width={600}
                height={900}
                className="w-52 h-[312px] rounded-xl shadow-lg border border-[var(--border-subtle)] shrink-0"
              />
              <div className="space-y-4 flex-1 w-full">
                <div>
                  <h3 className="text-sm font-semibold">Typographic Cover Generator</h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Rendered live via HTML5 Canvas (600×900 PNG) and embedded as <code className="mono">OEBPS/cover.png</code> inside your EPUB3.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCover}
                    onChange={(e) => setIncludeCover(e.target.checked)}
                  />
                  Include generated cover page in EPUB3
                </label>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)] block">Palette</span>
                  <div className="grid grid-cols-2 gap-2">
                    {COVER_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPaletteId(p.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                          paletteId === p.id
                            ? 'border-[#4F46E5] bg-[rgba(79,70,229,0.1)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ background: `linear-gradient(135deg, ${p.bg1}, ${p.bg2})` }}
                        />
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {rightTab === 'metadata' && (
            <div className="space-y-3.5 p-1">
              <div className="space-y-1">
                <label htmlFor="meta-title" className="text-xs font-medium text-[var(--text-secondary)]">
                  Book Title
                </label>
                <input
                  id="meta-title"
                  type="text"
                  value={metadata.title}
                  onChange={(e) => setMetadata((m) => ({ ...m, title: e.target.value }))}
                  className="lab-input w-full"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-author" className="text-xs font-medium text-[var(--text-secondary)]">
                  Author
                </label>
                <input
                  id="meta-author"
                  type="text"
                  value={metadata.author}
                  onChange={(e) => setMetadata((m) => ({ ...m, author: e.target.value }))}
                  className="lab-input w-full"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="meta-lang" className="text-xs font-medium text-[var(--text-secondary)]">
                    Language (BCP 47)
                  </label>
                  <input
                    id="meta-lang"
                    type="text"
                    value={metadata.language}
                    onChange={(e) => setMetadata((m) => ({ ...m, language: e.target.value }))}
                    placeholder="en"
                    className="lab-input w-full mono"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="meta-file" className="text-xs font-medium text-[var(--text-secondary)]">
                    Export Filename
                  </label>
                  <input
                    id="meta-file"
                    type="text"
                    value={baseName}
                    onChange={(e) => setBaseName(e.target.value)}
                    placeholder="my-book"
                    className="lab-input w-full mono"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-id" className="text-xs font-medium text-[var(--text-secondary)]">
                  Unique Identifier (ISBN / UUID)
                </label>
                <div className="flex gap-2">
                  <input
                    id="meta-id"
                    type="text"
                    value={metadata.identifier}
                    onChange={(e) => setMetadata((m) => ({ ...m, identifier: e.target.value }))}
                    className="lab-input w-full mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setMetadata((m) => ({
                        ...m,
                        identifier: `urn:uuid:${crypto.randomUUID()}`,
                      }))
                    }
                    title="Generate new UUID"
                    className="lab-btn-ghost px-3 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-desc" className="text-xs font-medium text-[var(--text-secondary)]">
                  Description (optional)
                </label>
                <textarea
                  id="meta-desc"
                  rows={3}
                  value={metadata.description ?? ''}
                  onChange={(e) => setMetadata((m) => ({ ...m, description: e.target.value }))}
                  className="lab-input w-full text-xs"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Hidden Print-Only Book Layout */}
      <article className="print-only-book" aria-hidden="true">
        <div style={{ padding: '4rem 2rem', textAlign: 'center', pageBreakAfter: 'always' }}>
          <p style={{ letterSpacing: '0.18em', fontSize: '0.75rem', textTransform: 'uppercase', color: '#4F46E5' }}>
            File Alchemy Edition
          </p>
          <h1 style={{ fontSize: '2.6rem', margin: '1.5rem 0 0.75rem' }}>{metadata.title}</h1>
          <p style={{ fontSize: '1.15rem', color: '#475569' }}>{metadata.author}</p>
        </div>
        {chapters.map((ch) => (
          <section
            key={ch.id}
            className="print-chapter"
            style={{
              fontFamily:
                preset === 'classic-serif'
                  ? 'Georgia, serif'
                  : preset === 'editorial-mono'
                    ? 'ui-monospace, Menlo, monospace'
                    : 'system-ui, sans-serif',
              lineHeight: 1.65,
              padding: '1rem 0',
            }}
            dangerouslySetInnerHTML={{ __html: ch.html }}
          />
        ))}
      </article>
    </div>
  );
}

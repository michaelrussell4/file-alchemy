import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Eye,
  File as FileIcon,
  Folder,
  FolderPlus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  extractEntryBytes,
  extractEntryText,
  inspectZipFile,
  packFilesToZip,
  type ZipEntryInfo,
} from '../converters/archives';
import { getBaseName } from '../utils/detectFormat';
import { downloadBytes, formatBytes } from '../utils/download';

interface ArchiveStudioProps {
  initialFiles?: File[] | null;
  onConsumedInitial?: () => void;
}

export function ArchiveStudio({ initialFiles, onConsumedInitial }: ArchiveStudioProps) {
  const packInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [mode, setMode] = useState<'pack' | 'inspect'>('pack');

  // Pack state
  const [packFiles, setPackFiles] = useState<{ id: string; name: string; file: File }[]>([]);
  const [archiveName, setArchiveName] = useState('bundle');
  const [compressionLevel, setCompressionLevel] = useState(6);
  const [progress, setProgress] = useState<number | null>(null);

  // Inspect state
  const [zipName, setZipName] = useState('');
  const [entries, setEntries] = useState<ZipEntryInfo[]>([]);
  const [totalUncompressed, setTotalUncompressed] = useState(0);
  const [totalCompressed, setTotalCompressed] = useState(0);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewContent, setPreviewContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openZipForInspect = async (file: File) => {
    setError(null);
    try {
      const info = await inspectZipFile(file);
      setMode('inspect');
      setZipName(file.name);
      setEntries(info.entries);
      setTotalUncompressed(info.totalUncompressed);
      setTotalCompressed(info.totalCompressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read ZIP archive.');
    }
  };

  const addPackFiles = (files: File[]) => {
    setMode('pack');
    setPackFiles((prev) => [
      ...prev,
      ...files.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${file.name}`,
        name: file.name,
        file,
      })),
    ]);
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      if (initialFiles.length === 1 && initialFiles[0].name.toLowerCase().endsWith('.zip')) {
        void openZipForInspect(initialFiles[0]).finally(() => onConsumedInitial?.());
      } else {
        addPackFiles(initialFiles);
        if (initialFiles.length === 1) {
          setArchiveName(getBaseName(initialFiles[0].name) || 'bundle');
        }
        onConsumedInitial?.();
      }
    }
  }, [initialFiles]);

  const handleBuildZip = async () => {
    if (packFiles.length === 0) return;
    setError(null);
    setProgress(0);
    try {
      const bytes = await packFilesToZip(packFiles, compressionLevel, setProgress);
      downloadBytes(bytes, `${archiveName.trim() || 'bundle'}.zip`, 'application/zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build ZIP archive.');
    } finally {
      setProgress(null);
    }
  };

  const handlePreviewEntry = async (entry: ZipEntryInfo) => {
    setPreviewTitle(entry.name);
    setPreviewContent('Loading…');
    dialogRef.current?.showModal();
    try {
      const text = await extractEntryText(entry);
      setPreviewContent(text);
    } catch (err) {
      setPreviewContent(`Failed to preview: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  };

  const handleExtractSingle = async (entry: ZipEntryInfo) => {
    const bytes = await extractEntryBytes(entry);
    const filename = entry.name.split('/').pop() || 'file';
    downloadBytes(bytes, filename, 'application/octet-stream');
  };

  const handleExtractAll = async () => {
    const fileEntries = entries.filter((e) => !e.isDir);
    for (const entry of fileEntries) {
      await handleExtractSingle(entry);
    }
  };

  const totalPackBytes = packFiles.reduce((s, f) => s + f.file.size, 0);
  const overallRatio =
    totalUncompressed > 0
      ? Math.max(0, Math.round((1 - totalCompressed / totalUncompressed) * 100))
      : 0;

  return (
    <div className="space-y-5">
      <div className="lab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'rgba(2, 132, 199, 0.14)', color: '#0284C7' }}
          >
            <Archive className="w-3.5 h-3.5" />
            Archives Studio
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setMode('pack')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'pack' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              Pack ZIP
            </button>
            <button
              type="button"
              onClick={() => setMode('inspect')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'inspect' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              Inspect / Extract
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={packInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length > 0) addPackFiles(files);
              e.target.value = '';
            }}
          />
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void openZipForInspect(f);
              e.target.value = '';
            }}
          />

          {mode === 'pack' ? (
            <>
              <button
                type="button"
                onClick={() => packInputRef.current?.click()}
                className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Add Files
              </button>
              <button
                type="button"
                disabled={packFiles.length === 0 || progress !== null}
                onClick={() => void handleBuildZip()}
                className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {progress !== null ? `Packing ${progress}%` : 'Build & Download .zip'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => zipInputRef.current?.click()}
                className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Open .zip
              </button>
              <button
                type="button"
                disabled={entries.filter((e) => !e.isDir).length === 0}
                onClick={() => void handleExtractAll()}
                className="lab-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Extract All
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3 text-xs">
          {error}
        </div>
      )}

      {mode === 'pack' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lab-card p-5 lg:col-span-4 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Archive Settings
            </h2>
            <div className="space-y-1">
              <label htmlFor="zip-name" className="text-xs font-medium text-[var(--text-secondary)]">
                Archive Name
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="zip-name"
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  className="lab-input flex-1 mono text-xs"
                />
                <span className="text-xs mono text-[var(--text-muted)]">.zip</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="zip-level" className="text-[var(--text-secondary)] font-medium">
                  DEFLATE Level
                </label>
                <span className="mono font-semibold">{compressionLevel === 0 ? 'Store (0)' : compressionLevel}</span>
              </div>
              <input
                id="zip-level"
                type="range"
                min={0}
                max={9}
                value={compressionLevel}
                onChange={(e) => setCompressionLevel(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="lab-subtle rounded-xl p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Files queued</span>
                <span className="mono font-semibold">{packFiles.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Total uncompressed</span>
                <span className="mono font-semibold">{formatBytes(totalPackBytes)}</span>
              </div>
            </div>
          </section>

          <section className="lab-card p-5 lg:col-span-8">
            {packFiles.length === 0 ? (
              <div
                onClick={() => packInputRef.current?.click()}
                className="min-h-[260px] rounded-xl border-2 border-dashed border-[var(--border-strong)] hover:border-[#0284C7] flex flex-col items-center justify-center gap-2 cursor-pointer text-center p-8"
              >
                <FolderPlus className="w-8 h-8 text-[#0284C7]" />
                <p className="text-sm font-semibold">Add multiple files to bundle into a ZIP</p>
                <p className="text-xs text-[var(--text-muted)]">Everything compresses locally in browser memory.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {packFiles.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileIcon className="w-4 h-4 text-[#0284C7] shrink-0" />
                      <span className="text-xs font-medium truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] mono text-[var(--text-muted)]">{formatBytes(item.file.size)}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => setPackFiles((prev) => prev.filter((p) => p.id !== item.id))}
                        className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <section className="lab-card p-5 space-y-4">
          {entries.length === 0 ? (
            <div
              onClick={() => zipInputRef.current?.click()}
              className="min-h-[260px] rounded-xl border-2 border-dashed border-[var(--border-strong)] hover:border-[#0284C7] flex flex-col items-center justify-center gap-2 cursor-pointer text-center p-8"
            >
              <Archive className="w-8 h-8 text-[#0284C7]" />
              <p className="text-sm font-semibold">Drop or click to inspect any .zip archive</p>
              <p className="text-xs text-[var(--text-muted)]">
                Browse file tree, view compression ratios, preview text files, and extract selectively.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold mono">{zipName}</span>
                <span className="text-[var(--text-muted)] mono">
                  {entries.filter((e) => !e.isDir).length} files · {formatBytes(totalCompressed)} / {formatBytes(totalUncompressed)} ({overallRatio}% saved)
                </span>
              </div>
              <div className="overflow-auto rounded-xl border border-[var(--border-subtle)] max-h-[420px]">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-[var(--bg-subtle)] z-10">
                    <tr>
                      <th scope="col" className="text-left px-3 py-2 font-semibold border-b border-[var(--border-subtle)]">Path</th>
                      <th scope="col" className="text-right px-3 py-2 font-semibold border-b border-[var(--border-subtle)]">Original</th>
                      <th scope="col" className="text-right px-3 py-2 font-semibold border-b border-[var(--border-subtle)]">Packed</th>
                      <th scope="col" className="text-right px-3 py-2 font-semibold border-b border-[var(--border-subtle)]">Saved</th>
                      <th scope="col" className="text-right px-3 py-2 font-semibold border-b border-[var(--border-subtle)]">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry) => (
                      <tr key={entry.name} className="hover:bg-[var(--bg-subtle)]/60">
                        <td className="px-3 py-2 border-b border-[var(--border-subtle)] mono">
                          <span className="inline-flex items-center gap-1.5">
                            {entry.isDir ? (
                              <Folder className="w-3.5 h-3.5 text-[#0284C7]" />
                            ) : (
                              <FileIcon className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            )}
                            {entry.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 border-b border-[var(--border-subtle)] text-right mono text-[var(--text-secondary)]">
                          {entry.isDir ? '—' : formatBytes(entry.uncompressedSize)}
                        </td>
                        <td className="px-3 py-2 border-b border-[var(--border-subtle)] text-right mono text-[var(--text-secondary)]">
                          {entry.isDir ? '—' : formatBytes(entry.compressedSize)}
                        </td>
                        <td className="px-3 py-2 border-b border-[var(--border-subtle)] text-right mono text-[#0D9488]">
                          {entry.isDir ? '—' : `${entry.compressionRatio}%`}
                        </td>
                        <td className="px-3 py-2 border-b border-[var(--border-subtle)] text-right whitespace-nowrap">
                          {!entry.isDir && (
                            <div className="inline-flex items-center gap-1.5">
                              {entry.isTextPreviewable && (
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewEntry(entry)}
                                  title="Preview text"
                                  className="lab-btn-ghost p-1 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleExtractSingle(entry)}
                                title="Download file"
                                className="lab-btn-ghost p-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Native <dialog> for archive text preview (no role="dialog" / aria-modal) */}
      <dialog ref={dialogRef} onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
          <h3 className="text-sm font-semibold mono truncate pr-4">{previewTitle}</h3>
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => dialogRef.current?.close()}
            className="lab-btn-ghost p-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <pre className="p-4 text-xs mono overflow-auto max-h-[70vh] whitespace-pre-wrap break-words m-0 bg-[var(--bg-subtle)]">
          {previewContent}
        </pre>
      </dialog>
    </div>
  );
}

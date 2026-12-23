import { useState } from 'react';
import {
  Archive,
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  Home,
  Image as ImageIcon,
  Music,
} from 'lucide-react';
import { ArchiveStudio } from './components/ArchiveStudio';
import { AudioStudio } from './components/AudioStudio';
import { DataStudio } from './components/DataStudio';
import { DocsStudio } from './components/DocsStudio';
import { Dropzone } from './components/Dropzone';
import { ImageStudio } from './components/ImageStudio';
import { ThemeToggle } from './components/ThemeToggle';
import { detectFormat, FAMILY_META, type FormatFamily } from './utils/detectFormat';

type ActiveTab = 'home' | FormatFamily;

const NAV_TABS: { id: FormatFamily; icon: typeof BookOpen }[] = [
  { id: 'docs', icon: BookOpen },
  { id: 'data', icon: FileSpreadsheet },
  { id: 'images', icon: ImageIcon },
  { id: 'audio', icon: Music },
  { id: 'archives', icon: Archive },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [routedFile, setRoutedFile] = useState<File | null>(null);
  const [routedArchiveFiles, setRoutedArchiveFiles] = useState<File[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleFilesDropped = (files: File[]) => {
    if (files.length === 0) return;

    if (files.length > 1) {
      setRoutedArchiveFiles(files);
      setActiveTab('archives');
      setNotice(`Auto-routed ${files.length} files to Archives (Pack ZIP)`);
      return;
    }

    const file = files[0];
    const det = detectFormat(file);
    if (det.family === 'unknown') {
      setRoutedArchiveFiles([file]);
      setActiveTab('archives');
      setNotice(`Unrecognized format "${file.name}" — opened in Archives to pack as ZIP`);
      return;
    }

    if (det.family === 'archives') {
      setRoutedArchiveFiles([file]);
      setRoutedFile(null);
    } else {
      setRoutedFile(file);
      setRoutedArchiveFiles(null);
    }
    setActiveTab(det.family);
    setNotice(`Detected ${det.label} → ${FAMILY_META[det.family].label}`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setNotice(null);
            }}
            className="inline-flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#14B8A6] text-white flex items-center justify-center shadow-sm">
              <FlaskConical className="w-4.5 h-4.5" />
            </div>
            <div className="text-left leading-tight">
              <div className="text-sm font-bold tracking-tight">File Alchemy</div>
              <div className="text-[10px] text-[var(--text-muted)] font-medium hidden sm:block">
                Local Utility Matrix
              </div>
            </div>
          </button>

          <nav aria-label="Conversion studios" className="flex items-center gap-1 overflow-x-auto py-1">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                activeTab === 'home'
                  ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Dropzone</span>
            </button>

            {NAV_TABS.map(({ id, icon: Icon }) => {
              const meta = FAMILY_META[id];
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 transition-all"
                  style={
                    active
                      ? { backgroundColor: meta.bgTint, color: meta.color }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 ${activeTab === 'docs' ? '' : 'no-print'}`}>
        {notice && activeTab !== 'home' && (
          <div className="no-print mb-4 px-3.5 py-2 rounded-xl border border-[#14B8A6]/35 bg-[rgba(20,184,166,0.09)] text-xs font-medium flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <Dropzone
            onFilesDropped={handleFilesDropped}
            onSelectFamily={(fam) => {
              setNotice(null);
              setActiveTab(fam);
            }}
          />
        )}

        {activeTab === 'docs' && (
          <DocsStudio
            initialFile={routedFile}
            onConsumedInitial={() => setRoutedFile(null)}
          />
        )}

        {activeTab === 'data' && (
          <DataStudio
            initialFile={routedFile}
            onConsumedInitial={() => setRoutedFile(null)}
          />
        )}

        {activeTab === 'images' && (
          <ImageStudio
            initialFile={routedFile}
            onConsumedInitial={() => setRoutedFile(null)}
          />
        )}

        {activeTab === 'audio' && (
          <AudioStudio
            initialFile={routedFile}
            onConsumedInitial={() => setRoutedFile(null)}
          />
        )}

        {activeTab === 'archives' && (
          <ArchiveStudio
            initialFiles={routedArchiveFiles}
            onConsumedInitial={() => setRoutedArchiveFiles(null)}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>File Alchemy · All conversions execute locally in your browser.</span>
          <div className="flex items-center gap-4">
            <a
              href="https://michaelrussell4.github.io/"
              className="font-medium text-[var(--text-secondary)] hover:text-[#4F46E5] transition-colors"
            >
              ← Portfolio Hub
            </a>
            <a
              href="https://github.com/michaelrussell4/file-alchemy"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--text-secondary)] hover:text-[#14B8A6] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

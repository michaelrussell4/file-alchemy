# File Alchemy

**Zero-server, browser-only universal file converter studio.** Drop any supported file to auto-detect its format and transmute it locally — your files never leave your device.

**Live Site:** https://michaelrussell4.github.io/file-alchemy/

## Features

- **Smart Universal Dropzone & Format Matrix:** Auto-detects file extension and MIME type (`src/utils/detectFormat.ts`) and jumps directly to the matching studio. Dropping multiple files automatically launches Archive Pack mode.
- **Documents & Ebooks Studio** (`src/converters/docs.ts`, `src/converters/epubBuilder.ts`):
  - Inputs: Markdown (`.md`), HTML (`.html`), Plain Text (`.txt`), Word (`.docx` via `mammoth`), or direct paste/edit.
  - Outputs:
    - **Standards-compliant EPUB3** (`jszip` with uncompressed `mimetype` stored first, `META-INF/container.xml`, `OEBPS/content.opf`, `OEBPS/nav.xhtml`, chapters split on `#`/`##`, metadata form, 3 typography presets, HTML5 Canvas typographic cover generator, and sandboxed live e-reader preview).
    - **PDF** (`pdf-lib` paginated export + crisp `@media print` typeset book layout).
    - **Clean HTML**, **Markdown**, and **Plain Text**.
- **Data & Spreadsheets** (`src/converters/data.ts`):
  - Bidirectional conversion across **CSV**, **TSV**, **JSON**, **YAML** (`js-yaml`), **XML**, **Excel `.xlsx`** (`xlsx`), **Markdown Table**, and **SQL `INSERT` statements** (configurable table name).
  - Live formatted tabular preview + raw code preview + one-click copy/download.
- **Images & Icons** (`src/converters/images.ts`, `src/converters/icoBuilder.ts`):
  - Inputs: PNG, JPEG, WebP, BMP, SVG.
  - Outputs: PNG, JPEG (background fill selector), WebP, **multi-size `.ico` favicon** (16×16, 32×32, and 48×48 PNG frames packed with valid `ICONDIR`/`ICONDIRENTRY` binary headers), and copyable **Base64 Data URI**.
- **Audio Studio** (`src/converters/audio.ts`):
  - Decodes browser-supported audio (WAV, MP3, OGG, M4A, FLAC) via Web Audio API.
  - Exports **16-bit PCM WAV (Stereo/Original)** or **Voice Mono 22,050 Hz WAV**, with peak normalization, trim range, linear fade-in/out, waveform canvas preview, and audio playback.
- **Archives Studio** (`src/converters/archives.ts`):
  - **Pack mode:** Queue multiple files, pick archive name & DEFLATE compression level, and build `.zip`.
  - **Inspect / Extract mode:** Browse `.zip` contents, uncompressed/compressed sizes, compression ratios, preview text files inside a native `<dialog>`, and download single entries or extract all.

## Development

```bash
npm install
npm run dev
```

### Tests & Production Build

```bash
npm test
npm run build
```

## Tech Stack

React 19 · TypeScript 5.8 · Vite 7 · Tailwind CSS v4 · Vitest · JSZip · js-yaml · mammoth · SheetJS (`xlsx`) · pdf-lib · Lucide Icons

---

Part of the [michaelrussell4](https://michaelrussell4.github.io/) utility studio collection.

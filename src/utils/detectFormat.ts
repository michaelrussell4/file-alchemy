export type FormatFamily = 'docs' | 'data' | 'images' | 'audio' | 'archives';

export type DocFormat = 'md' | 'html' | 'txt' | 'docx';
export type DataFormat = 'csv' | 'tsv' | 'json' | 'yaml' | 'xml' | 'xlsx' | 'md-table' | 'sql';
export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'bmp' | 'svg';
export type AudioFormat = 'wav' | 'mp3' | 'ogg' | 'm4a' | 'flac';
export type ArchiveFormat = 'zip';

export type FormatId = DocFormat | DataFormat | ImageFormat | AudioFormat | ArchiveFormat | 'unknown';

export interface FamilyMeta {
  id: FormatFamily;
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
  description: string;
  inputs: string[];
  outputs: string[];
}

export const FAMILY_META: Record<FormatFamily, FamilyMeta> = {
  docs: {
    id: 'docs',
    label: 'Documents & Ebooks',
    shortLabel: 'Docs',
    color: '#4F46E5',
    bgTint: 'rgba(79, 70, 229, 0.12)',
    description: 'Markdown, HTML, TXT & DOCX into valid EPUB3 ebooks, PDFs, clean HTML & print layouts.',
    inputs: ['MD', 'HTML', 'TXT', 'DOCX'],
    outputs: ['EPUB3', 'PDF', 'Print', 'HTML', 'MD', 'TXT'],
  },
  data: {
    id: 'data',
    label: 'Data & Spreadsheets',
    shortLabel: 'Data',
    color: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.12)',
    description: 'Bidirectional conversion across CSV, TSV, JSON, YAML, XML, Excel, Markdown Table & SQL.',
    inputs: ['CSV', 'TSV', 'JSON', 'YAML', 'XML', 'XLSX'],
    outputs: ['CSV', 'TSV', 'JSON', 'YAML', 'XML', 'XLSX', 'MD Table', 'SQL'],
  },
  images: {
    id: 'images',
    label: 'Images & Icons',
    shortLabel: 'Images',
    color: '#D946EF',
    bgTint: 'rgba(217, 70, 239, 0.12)',
    description: 'Transcode PNG, JPEG, WebP, BMP & SVG, build multi-size .ico favicons, or copy Data URIs.',
    inputs: ['PNG', 'JPEG', 'WebP', 'BMP', 'SVG'],
    outputs: ['PNG', 'JPEG', 'WebP', 'ICO', 'Base64'],
  },
  audio: {
    id: 'audio',
    label: 'Audio',
    shortLabel: 'Audio',
    color: '#F97316',
    bgTint: 'rgba(249, 115, 22, 0.12)',
    description: 'Decode WAV, MP3, OGG, M4A & FLAC to 16-bit PCM WAV or Voice Mono 22 kHz with normalize & fade.',
    inputs: ['WAV', 'MP3', 'OGG', 'M4A', 'FLAC'],
    outputs: ['WAV Stereo', 'WAV Mono 22kHz'],
  },
  archives: {
    id: 'archives',
    label: 'Archives',
    shortLabel: 'Archives',
    color: '#0284C7',
    bgTint: 'rgba(2, 132, 199, 0.12)',
    description: 'Pack multiple files into a clean ZIP or inspect, preview & extract entries from any ZIP.',
    inputs: ['ZIP', 'Any files'],
    outputs: ['ZIP Pack', 'Extract'],
  },
};

export interface DetectionResult {
  family: FormatFamily | 'unknown';
  format: FormatId;
  extension: string;
  label: string;
  targets: string[];
  color: string;
}

const DOC_TARGETS = ['epub', 'pdf', 'print', 'html', 'md', 'txt'];
const DATA_TARGETS = ['csv', 'tsv', 'json', 'yaml', 'xml', 'xlsx', 'md-table', 'sql'];
const IMAGE_TARGETS = ['png', 'jpeg', 'webp', 'ico', 'base64'];
const AUDIO_TARGETS = ['wav-pcm', 'wav-mono-22050'];
const ARCHIVE_TARGETS = ['extract', 'inspect', 'pack'];

const EXTENSION_MAP: Record<string, { family: FormatFamily; format: FormatId; label: string }> = {
  // Docs
  md: { family: 'docs', format: 'md', label: 'Markdown' },
  markdown: { family: 'docs', format: 'md', label: 'Markdown' },
  mdx: { family: 'docs', format: 'md', label: 'Markdown' },
  html: { family: 'docs', format: 'html', label: 'HTML' },
  htm: { family: 'docs', format: 'html', label: 'HTML' },
  xhtml: { family: 'docs', format: 'html', label: 'XHTML' },
  txt: { family: 'docs', format: 'txt', label: 'Plain Text' },
  text: { family: 'docs', format: 'txt', label: 'Plain Text' },
  docx: { family: 'docs', format: 'docx', label: 'Word Document' },

  // Data
  csv: { family: 'data', format: 'csv', label: 'CSV' },
  tsv: { family: 'data', format: 'tsv', label: 'TSV' },
  tab: { family: 'data', format: 'tsv', label: 'TSV' },
  json: { family: 'data', format: 'json', label: 'JSON' },
  yaml: { family: 'data', format: 'yaml', label: 'YAML' },
  yml: { family: 'data', format: 'yaml', label: 'YAML' },
  xml: { family: 'data', format: 'xml', label: 'XML' },
  xlsx: { family: 'data', format: 'xlsx', label: 'Excel Workbook' },
  xls: { family: 'data', format: 'xlsx', label: 'Excel Workbook' },
  sql: { family: 'data', format: 'sql', label: 'SQL' },

  // Images
  png: { family: 'images', format: 'png', label: 'PNG Image' },
  jpg: { family: 'images', format: 'jpeg', label: 'JPEG Image' },
  jpeg: { family: 'images', format: 'jpeg', label: 'JPEG Image' },
  webp: { family: 'images', format: 'webp', label: 'WebP Image' },
  bmp: { family: 'images', format: 'bmp', label: 'BMP Image' },
  svg: { family: 'images', format: 'svg', label: 'SVG Vector' },

  // Audio
  wav: { family: 'audio', format: 'wav', label: 'WAV Audio' },
  wave: { family: 'audio', format: 'wav', label: 'WAV Audio' },
  mp3: { family: 'audio', format: 'mp3', label: 'MP3 Audio' },
  ogg: { family: 'audio', format: 'ogg', label: 'OGG Audio' },
  oga: { family: 'audio', format: 'ogg', label: 'OGG Audio' },
  m4a: { family: 'audio', format: 'm4a', label: 'M4A Audio' },
  aac: { family: 'audio', format: 'm4a', label: 'M4A / AAC Audio' },
  flac: { family: 'audio', format: 'flac', label: 'FLAC Audio' },

  // Archives
  zip: { family: 'archives', format: 'zip', label: 'ZIP Archive' },
};

const MIME_MAP: Record<string, { family: FormatFamily; format: FormatId; label: string }> = {
  'text/markdown': { family: 'docs', format: 'md', label: 'Markdown' },
  'text/html': { family: 'docs', format: 'html', label: 'HTML' },
  'application/xhtml+xml': { family: 'docs', format: 'html', label: 'XHTML' },
  'text/plain': { family: 'docs', format: 'txt', label: 'Plain Text' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    family: 'docs',
    format: 'docx',
    label: 'Word Document',
  },

  'text/csv': { family: 'data', format: 'csv', label: 'CSV' },
  'text/tab-separated-values': { family: 'data', format: 'tsv', label: 'TSV' },
  'application/json': { family: 'data', format: 'json', label: 'JSON' },
  'application/x-yaml': { family: 'data', format: 'yaml', label: 'YAML' },
  'text/yaml': { family: 'data', format: 'yaml', label: 'YAML' },
  'application/xml': { family: 'data', format: 'xml', label: 'XML' },
  'text/xml': { family: 'data', format: 'xml', label: 'XML' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    family: 'data',
    format: 'xlsx',
    label: 'Excel Workbook',
  },
  'application/vnd.ms-excel': { family: 'data', format: 'xlsx', label: 'Excel Workbook' },
  'application/sql': { family: 'data', format: 'sql', label: 'SQL' },

  'image/png': { family: 'images', format: 'png', label: 'PNG Image' },
  'image/jpeg': { family: 'images', format: 'jpeg', label: 'JPEG Image' },
  'image/webp': { family: 'images', format: 'webp', label: 'WebP Image' },
  'image/bmp': { family: 'images', format: 'bmp', label: 'BMP Image' },
  'image/svg+xml': { family: 'images', format: 'svg', label: 'SVG Vector' },

  'audio/wav': { family: 'audio', format: 'wav', label: 'WAV Audio' },
  'audio/x-wav': { family: 'audio', format: 'wav', label: 'WAV Audio' },
  'audio/wave': { family: 'audio', format: 'wav', label: 'WAV Audio' },
  'audio/mpeg': { family: 'audio', format: 'mp3', label: 'MP3 Audio' },
  'audio/mp3': { family: 'audio', format: 'mp3', label: 'MP3 Audio' },
  'audio/ogg': { family: 'audio', format: 'ogg', label: 'OGG Audio' },
  'audio/mp4': { family: 'audio', format: 'm4a', label: 'M4A Audio' },
  'audio/x-m4a': { family: 'audio', format: 'm4a', label: 'M4A Audio' },
  'audio/flac': { family: 'audio', format: 'flac', label: 'FLAC Audio' },
  'audio/x-flac': { family: 'audio', format: 'flac', label: 'FLAC Audio' },

  'application/zip': { family: 'archives', format: 'zip', label: 'ZIP Archive' },
  'application/x-zip-compressed': { family: 'archives', format: 'zip', label: 'ZIP Archive' },
};

export function getExtension(filename: string): string {
  const clean = filename.trim().split(/[\\/]/).pop() ?? '';
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1).toLowerCase();
}

export function getBaseName(filename: string): string {
  const clean = filename.trim().split(/[\\/]/).pop() ?? 'output';
  const idx = clean.lastIndexOf('.');
  return idx > 0 ? clean.slice(0, idx) : clean;
}

export function targetsForFamily(family: FormatFamily): string[] {
  switch (family) {
    case 'docs':
      return [...DOC_TARGETS];
    case 'data':
      return [...DATA_TARGETS];
    case 'images':
      return [...IMAGE_TARGETS];
    case 'audio':
      return [...AUDIO_TARGETS];
    case 'archives':
      return [...ARCHIVE_TARGETS];
  }
}

export function detectFormat(file: { name: string; type?: string }): DetectionResult {
  const ext = getExtension(file.name);
  const mime = (file.type ?? '').split(';')[0].trim().toLowerCase();

  // Prefer specific extension match first (browsers sometimes report .md or .yaml as text/plain)
  const hit = EXTENSION_MAP[ext] ?? MIME_MAP[mime];
  if (hit) {
    const meta = FAMILY_META[hit.family];
    return {
      family: hit.family,
      format: hit.format,
      extension: ext,
      label: hit.label,
      targets: targetsForFamily(hit.family),
      color: meta.color,
    };
  }

  return {
    family: 'unknown',
    format: 'unknown',
    extension: ext,
    label: ext ? ext.toUpperCase() : 'Unknown',
    targets: ['pack'],
    color: '#64748B',
  };
}

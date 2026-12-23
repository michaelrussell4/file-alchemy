import { describe, expect, it } from 'vitest';
import { detectFormat, getBaseName, getExtension } from '../src/utils/detectFormat';

describe('detectFormat', () => {
  it('maps document extensions to docs family', () => {
    for (const [name, fmt] of [
      ['notes.md', 'md'],
      ['book.markdown', 'md'],
      ['page.html', 'html'],
      ['index.htm', 'html'],
      ['readme.txt', 'txt'],
      ['draft.docx', 'docx'],
    ] as const) {
      const res = detectFormat({ name });
      expect(res.family).toBe('docs');
      expect(res.format).toBe(fmt);
      expect(res.targets).toContain('epub');
      expect(res.targets).toContain('pdf');
    }
  });

  it('maps data & spreadsheet extensions to data family', () => {
    for (const [name, fmt] of [
      ['users.csv', 'csv'],
      ['metrics.tsv', 'tsv'],
      ['config.json', 'json'],
      ['pipeline.yaml', 'yaml'],
      ['docker.yml', 'yaml'],
      ['feed.xml', 'xml'],
      ['budget.xlsx', 'xlsx'],
      ['seed.sql', 'sql'],
    ] as const) {
      const res = detectFormat({ name });
      expect(res.family).toBe('data');
      expect(res.format).toBe(fmt);
      expect(res.targets).toContain('json');
      expect(res.targets).toContain('xlsx');
      expect(res.targets).toContain('sql');
    }
  });

  it('maps image extensions to images family', () => {
    for (const [name, fmt] of [
      ['photo.png', 'png'],
      ['banner.jpg', 'jpeg'],
      ['hero.jpeg', 'jpeg'],
      ['thumb.webp', 'webp'],
      ['raw.bmp', 'bmp'],
      ['logo.svg', 'svg'],
    ] as const) {
      const res = detectFormat({ name });
      expect(res.family).toBe('images');
      expect(res.format).toBe(fmt);
      expect(res.targets).toContain('ico');
      expect(res.targets).toContain('base64');
    }
  });

  it('maps audio extensions to audio family', () => {
    for (const [name, fmt] of [
      ['clip.wav', 'wav'],
      ['song.mp3', 'mp3'],
      ['voice.ogg', 'ogg'],
      ['memo.m4a', 'm4a'],
      ['master.flac', 'flac'],
    ] as const) {
      const res = detectFormat({ name });
      expect(res.family).toBe('audio');
      expect(res.format).toBe(fmt);
      expect(res.targets).toContain('wav-pcm');
      expect(res.targets).toContain('wav-mono-22050');
    }
  });

  it('maps zip to archives family', () => {
    const res = detectFormat({ name: 'bundle.zip', type: 'application/zip' });
    expect(res.family).toBe('archives');
    expect(res.format).toBe('zip');
    expect(res.targets).toContain('extract');
  });

  it('falls back to MIME type when extension is absent', () => {
    expect(detectFormat({ name: 'upload', type: 'application/json' }).format).toBe('json');
    expect(detectFormat({ name: 'upload', type: 'image/svg+xml' }).format).toBe('svg');
    expect(detectFormat({ name: 'upload', type: 'audio/mpeg' }).format).toBe('mp3');
    expect(detectFormat({ name: 'upload', type: 'text/html; charset=utf-8' }).format).toBe('html');
  });

  it('prefers specific extension over generic text/plain MIME', () => {
    const res = detectFormat({ name: 'chapter.md', type: 'text/plain' });
    expect(res.format).toBe('md');
  });

  it('returns unknown for unsupported formats and handles helper utilities', () => {
    expect(detectFormat({ name: 'archive.bin' }).family).toBe('unknown');
    expect(getExtension('path/to/My.File.YAML')).toBe('yaml');
    expect(getBaseName('path/to/My.File.YAML')).toBe('My.File');
  });
});

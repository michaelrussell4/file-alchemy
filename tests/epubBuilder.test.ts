import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildEpub3, splitMarkdownIntoChapters } from '../src/converters/epubBuilder';

const SAMPLE_MD = [
  '# Book Opening',
  '',
  'Introductory paragraph with **bold** and *italic*.',
  '',
  '# Chapter One',
  '',
  '```markdown',
  '# Not a chapter heading inside code fence',
  '```',
  '',
  'A paragraph inside chapter one.',
  '',
  '## Chapter Two',
  '',
  '- Item A',
  '- Item B',
].join('\n');

describe('epubBuilder', () => {
  it('splits markdown into chapters on # and ## while ignoring headings inside fences', () => {
    const chapters = splitMarkdownIntoChapters(SAMPLE_MD, 'Fallback');
    expect(chapters.length).toBe(3);
    expect(chapters.map((c) => c.title)).toEqual(['Book Opening', 'Chapter One', 'Chapter Two']);
    expect(chapters[1].html).toContain('# Not a chapter heading inside code fence');
    expect(chapters[2].html).toContain('<ul>');
  });

  it('builds a valid EPUB3 archive with uncompressed mimetype first', async () => {
    const chapters = splitMarkdownIntoChapters(SAMPLE_MD, 'Fallback');
    const coverPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const epubBytes = await buildEpub3({
      metadata: {
        title: 'Alchemical Notes',
        author: 'Test Author',
        language: 'en',
        identifier: 'urn:uuid:12345678-1234-1234-1234-1234567890ab',
      },
      preset: 'classic-serif',
      chapters,
      coverPng,
    });

    // Verify raw ZIP local file header #1 is 'mimetype' with compression method 0 (STORE)
    const view = new DataView(epubBytes.buffer, epubBytes.byteOffset, epubBytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // PK\x03\x04 local file header signature
    const compressionMethod = view.getUint16(8, true);
    expect(compressionMethod).toBe(0); // STORE (uncompressed)
    const filenameLen = view.getUint16(26, true);
    const extraLen = view.getUint16(28, true);
    const firstName = new TextDecoder().decode(epubBytes.slice(30, 30 + filenameLen));
    expect(firstName).toBe('mimetype');
    const mimeStart = 30 + filenameLen + extraLen;
    const rawMime = new TextDecoder().decode(epubBytes.slice(mimeStart, mimeStart + 20));
    expect(rawMime).toBe('application/epub+zip');

    // Reopen with JSZip and verify required EPUB3 structure
    const zip = await JSZip.loadAsync(epubBytes);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');

    const containerXml = await zip.file('META-INF/container.xml')?.async('string');
    expect(containerXml).toContain('full-path="OEBPS/content.opf"');

    const opf = await zip.file('OEBPS/content.opf')?.async('string');
    expect(opf).toContain('version="3.0"');
    expect(opf).toContain('<dc:title>Alchemical Notes</dc:title>');
    expect(opf).toContain('<dc:creator>Test Author</dc:creator>');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain('properties="nav"');

    const nav = await zip.file('OEBPS/nav.xhtml')?.async('string');
    expect(nav).toContain('epub:type="toc"');
    expect(nav).toContain('chapter-1.xhtml');
    expect(nav).toContain('chapter-2.xhtml');
    expect(nav).toContain('chapter-3.xhtml');

    expect(zip.file('OEBPS/cover.png')).not.toBeNull();
    expect(zip.file('OEBPS/chapter-1.xhtml')).not.toBeNull();
    expect(zip.file('OEBPS/chapter-2.xhtml')).not.toBeNull();
    expect(zip.file('OEBPS/chapter-3.xhtml')).not.toBeNull();
  });
});

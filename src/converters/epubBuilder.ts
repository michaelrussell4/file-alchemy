import JSZip from 'jszip';

export type TypographyPreset = 'classic-serif' | 'modern-sans' | 'editorial-mono';

export interface EpubMetadata {
  title: string;
  author: string;
  language: string;
  identifier: string;
  description?: string;
  publisher?: string;
}

export interface EpubChapter {
  id: string;
  title: string;
  html: string;
}

export interface EpubBuildOptions {
  metadata: EpubMetadata;
  preset: TypographyPreset;
  chapters: EpubChapter[];
  coverPng?: Uint8Array;
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(text: string): string {
  return escapeXml(text);
}

function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:|mailto:|#|\.|\/)/i.test(trimmed)) return trimmed;
  return '#';
}

function renderInline(raw: string): string {
  // Tokenize inline code first so markdown inside backticks stays literal
  const codeSpans: string[] = [];
  let text = raw.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = codeSpans.push(`<code>${escapeXml(code)}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });

  text = escapeXml(text);

  // Images ![alt](src)
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, src: string) => {
    return `<img src="${escapeAttr(sanitizeUrl(src))}" alt="${escapeAttr(alt)}" />`;
  });

  // Links [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
    return `<a href="${escapeAttr(sanitizeUrl(href))}">${label}</a>`;
  });

  // Bold + italic
  text = text.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  text = text.replace(/(?<!\w)\*([^*]+)\*(?!\w)/g, '<em>$1</em>');
  text = text.replace(/(?<!\w)_([^_]+)_(?!\w)/g, '<em>$1</em>');
  text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  // Restore inline code spans
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => codeSpans[Number(idx)] ?? '');

  return text;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * Pure TypeScript Markdown → valid XHTML fragment converter.
 * Outputs self-closing XHTML tags (<br />, <hr />, <img />) safe for EPUB3 and HTML5.
 */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const lang = fenceMatch[2].trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const cls = lang ? ` class="language-${escapeAttr(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeXml(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />');
      i++;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      out.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody =
        bodyRows.length > 0
          ? `<tbody>${bodyRows
              .map(
                (r) =>
                  `<tr>${headers
                    .map((_, col) => `<td>${renderInline(r[col] ?? '')}</td>`)
                    .join('')}</tr>`,
              )
              .join('')}</tbody>`
          : '';
      out.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote>${markdownToHtml(quoteLines.join('\n'))}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (consume until blank line or block start)
    const pLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (!curTrim) break;
      if (
        pLines.length > 0 &&
        (/^#{1,6}\s+/.test(cur) ||
          /^(`{3,}|~{3,})/.test(curTrim) ||
          /^>/.test(curTrim) ||
          /^[-*+]\s+/.test(curTrim) ||
          /^\d+\.\s+/.test(curTrim) ||
          /^(\*{3,}|-{3,}|_{3,})$/.test(curTrim))
      ) {
        break;
      }
      pLines.push(curTrim);
      i++;
    }
    out.push(`<p>${pLines.map((l) => renderInline(l)).join('<br />\n')}</p>`);
  }

  return out.join('\n');
}

/**
 * Splits Markdown source into chapters on `#` or `##` headings (outside code fences).
 */
export function splitMarkdownIntoChapters(markdown: string, fallbackTitle = 'Chapter 1'): EpubChapter[] {
  const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rawSections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } | null = null;
  let inFence = false;
  let fenceMarker = '';

  for (const line of lines) {
    const trimmed = line.trim();
    const fence = trimmed.match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1].slice(0, 3);
      } else if (trimmed.startsWith(fenceMarker)) {
        inFence = false;
        fenceMarker = '';
      }
    }

    const heading = !inFence ? line.match(/^(#{1,2})\s+(.+?)\s*#*$/) : null;
    if (heading) {
      if (current && (current.lines.some((l) => l.trim().length > 0) || rawSections.length === 0)) {
        rawSections.push(current);
      }
      current = { title: heading[2].trim(), lines: [line] };
      continue;
    }

    if (!current) {
      current = { title: fallbackTitle, lines: [line] };
    } else {
      current.lines.push(line);
    }
  }

  if (current) {
    rawSections.push(current);
  }

  const nonEmpty = rawSections.filter((s) => s.lines.some((l) => l.trim().length > 0));
  if (nonEmpty.length === 0) {
    return [
      {
        id: 'chapter-1',
        title: fallbackTitle,
        html: `<p>${escapeXml('')}</p>`,
      },
    ];
  }

  return nonEmpty.map((sec, idx) => ({
    id: `chapter-${idx + 1}`,
    title: sec.title || `Chapter ${idx + 1}`,
    html: markdownToHtml(sec.lines.join('\n')),
  }));
}

export function getTypographyCss(preset: TypographyPreset): string {
  const fontMap: Record<TypographyPreset, { body: string; heading: string; lineHeight: string }> = {
    'classic-serif': {
      body: 'Georgia, "Iowan Old Style", "Palatino Linotype", serif',
      heading: 'Georgia, "Palatino Linotype", serif',
      lineHeight: '1.68',
    },
    'modern-sans': {
      body: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
      heading: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
      lineHeight: '1.62',
    },
    'editorial-mono': {
      body: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
      heading: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      lineHeight: '1.6',
    },
  };

  const t = fontMap[preset];
  return `body {
  font-family: ${t.body};
  line-height: ${t.lineHeight};
  color: #111827;
  margin: 1.2em;
}
h1, h2, h3, h4, h5, h6 {
  font-family: ${t.heading};
  color: #0f172a;
  line-height: 1.25;
  margin: 1.4em 0 0.6em;
  page-break-after: avoid;
}
h1 { font-size: 1.9em; border-bottom: 2px solid #4f46e5; padding-bottom: 0.25em; }
h2 { font-size: 1.4em; }
h3 { font-size: 1.15em; }
p { margin: 0 0 0.9em; text-align: left; }
blockquote {
  margin: 1em 0;
  padding: 0.6em 1em;
  border-left: 3px solid #4f46e5;
  background: #f3f4f6;
  color: #334155;
}
pre {
  background: #0f172a;
  color: #f8fafc;
  padding: 0.9em 1em;
  border-radius: 6px;
  overflow-x: auto;
  font-size: 0.88em;
}
code {
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.92em;
  background: #eef2ff;
  color: #3730a3;
  padding: 0.1em 0.3em;
  border-radius: 3px;
}
pre code { background: transparent; color: inherit; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: 0.92em; }
th, td { border: 1px solid #cbd5e1; padding: 0.45em 0.65em; text-align: left; }
th { background: #f1f5f9; font-weight: 600; }
hr { border: 0; border-top: 1px solid #cbd5e1; margin: 1.6em 0; }
img { max-width: 100%; height: auto; }
.cover-page { text-align: center; margin: 0; padding: 0; }
.cover-page img { max-width: 100%; max-height: 98vh; }
nav ol { padding-left: 1.4em; }
nav li { margin: 0.35em 0; }
`;
}

function wrapXhtml(title: string, lang: string, bodyContent: string, cssPath = 'styles.css'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeAttr(lang)}" lang="${escapeAttr(lang)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="${escapeAttr(cssPath)}" />
</head>
<body>
${bodyContent}
</body>
</html>
`;
}

/**
 * Generates a standards-compliant EPUB 3.0 archive as a Uint8Array.
 * `mimetype` is added FIRST with compression: 'STORE' so it is uncompressed at byte offset 0.
 */
export async function buildEpub3(options: EpubBuildOptions): Promise<Uint8Array> {
  const { metadata, preset, coverPng } = options;
  const lang = metadata.language?.trim() || 'en';
  const title = metadata.title?.trim() || 'Untitled Book';
  const author = metadata.author?.trim() || 'Unknown Author';
  const identifier = metadata.identifier?.trim() || `urn:uuid:file-alchemy-${Date.now()}`;
  const chapters =
    options.chapters.length > 0
      ? options.chapters
      : [{ id: 'chapter-1', title, html: '<p></p>' }];
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const zip = new JSZip();

  // 1. MUST be first and MUST be stored uncompressed (method 0) per EPUB OCF 3.x spec
  zip.file('mimetype', 'application/epub+zip', {
    compression: 'STORE',
    createFolders: false,
  });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>
`,
    { compression: 'DEFLATE', createFolders: false },
  );

  // 3. Stylesheet
  zip.file('OEBPS/styles.css', getTypographyCss(preset), {
    compression: 'DEFLATE',
    createFolders: false,
  });

  const manifestItems: string[] = [
    `<item id="styles" href="styles.css" media-type="text/css" />`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />`,
  ];
  const spineItems: string[] = [];

  // 4. Optional cover image & cover page
  if (coverPng && coverPng.byteLength > 0) {
    zip.file('OEBPS/cover.png', coverPng, {
      compression: 'DEFLATE',
      createFolders: false,
    });
    zip.file(
      'OEBPS/cover.xhtml',
      wrapXhtml(
        `${title} — Cover`,
        lang,
        `<div class="cover-page"><img src="cover.png" alt="${escapeAttr(title)} Cover" /></div>`,
      ),
      { compression: 'DEFLATE', createFolders: false },
    );
    manifestItems.push(
      `<item id="cover-image" href="cover.png" media-type="image/png" properties="cover-image" />`,
      `<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml" />`,
    );
    spineItems.push(`<itemref idref="cover" linear="yes" />`);
  }

  // 5. Chapter XHTML documents
  const navEntries: string[] = [];
  chapters.forEach((chapter, idx) => {
    const safeId = `chapter-${idx + 1}`;
    const filename = `${safeId}.xhtml`;
    zip.file(
      `OEBPS/${filename}`,
      wrapXhtml(chapter.title || `Chapter ${idx + 1}`, lang, chapter.html),
      { compression: 'DEFLATE', createFolders: false },
    );
    manifestItems.push(`<item id="${safeId}" href="${filename}" media-type="application/xhtml+xml" />`);
    spineItems.push(`<itemref idref="${safeId}" />`);
    navEntries.push(`<li><a href="${filename}">${escapeXml(chapter.title || `Chapter ${idx + 1}`)}</a></li>`);
  });

  // 6. OEBPS/nav.xhtml
  const navBody = `<nav epub:type="toc" id="toc">
  <h1>Table of Contents</h1>
  <ol>
    ${navEntries.join('\n    ')}
  </ol>
</nav>`;
  zip.file('OEBPS/nav.xhtml', wrapXhtml('Table of Contents', lang, navBody), {
    compression: 'DEFLATE',
    createFolders: false,
  });

  // 7. OEBPS/content.opf (EPUB 3.0)
  const descXml = metadata.description?.trim()
    ? `\n    <dc:description>${escapeXml(metadata.description.trim())}</dc:description>`
    : '';
  const pubXml = metadata.publisher?.trim()
    ? `\n    <dc:publisher>${escapeXml(metadata.publisher.trim())}</dc:publisher>`
    : '';

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${escapeAttr(lang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(identifier)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:language>${escapeXml(lang)}</dc:language>
    <dc:creator>${escapeXml(author)}</dc:creator>${descXml}${pubXml}
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine>
    ${spineItems.join('\n    ')}
  </spine>
</package>
`;

  zip.file('OEBPS/content.opf', opf, {
    compression: 'DEFLATE',
    createFolders: false,
  });

  // Do NOT pass a global compression option here, otherwise JSZip overrides per-file STORE on mimetype!
  return zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/epub+zip',
  });
}

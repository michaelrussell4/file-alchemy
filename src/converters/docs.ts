import mammoth from 'mammoth';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { DocFormat } from '../utils/detectFormat';
import {
  escapeXml,
  getTypographyCss,
  markdownToHtml,
  type EpubMetadata,
  type TypographyPreset,
} from './epubBuilder';

/**
 * Converts HTML into readable Markdown using DOMParser (safe, no script execution).
 */
export function htmlToMarkdown(html: string): string {
  if (typeof DOMParser === 'undefined') {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .trim();
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());

  function walk(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? '').replace(/\s+/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    const inner = () => Array.from(el.childNodes).map(walk).join('');

    switch (tag) {
      case 'h1':
        return `\n\n# ${inner().trim()}\n\n`;
      case 'h2':
        return `\n\n## ${inner().trim()}\n\n`;
      case 'h3':
        return `\n\n### ${inner().trim()}\n\n`;
      case 'h4':
        return `\n\n#### ${inner().trim()}\n\n`;
      case 'h5':
        return `\n\n##### ${inner().trim()}\n\n`;
      case 'h6':
        return `\n\n###### ${inner().trim()}\n\n`;
      case 'p':
        return `\n\n${inner().trim()}\n\n`;
      case 'br':
        return '\n';
      case 'hr':
        return '\n\n---\n\n';
      case 'strong':
      case 'b':
        return `**${inner().trim()}**`;
      case 'em':
      case 'i':
        return `*${inner().trim()}*`;
      case 'del':
      case 's':
        return `~~${inner().trim()}~~`;
      case 'code':
        if (el.parentElement?.tagName.toLowerCase() === 'pre') return el.textContent ?? '';
        return `\`${el.textContent ?? ''}\``;
      case 'pre':
        return `\n\n\`\`\`\n${(el.textContent ?? '').trimEnd()}\n\`\`\`\n\n`;
      case 'blockquote':
        return `\n\n${inner()
          .trim()
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n')}\n\n`;
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        const text = inner().trim() || href;
        return href ? `[${text}](${href})` : text;
      }
      case 'img': {
        const src = el.getAttribute('src') ?? '';
        const alt = el.getAttribute('alt') ?? '';
        return src ? `![${alt}](${src})` : '';
      }
      case 'ul':
        return `\n\n${Array.from(el.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li) => `- ${walk(li).trim()}`)
          .join('\n')}\n\n`;
      case 'ol':
        return `\n\n${Array.from(el.children)
          .filter((c) => c.tagName.toLowerCase() === 'li')
          .map((li, idx) => `${idx + 1}. ${walk(li).trim()}`)
          .join('\n')}\n\n`;
      case 'li':
        return inner().trim();
      case 'table': {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map((cell) => walk(cell).trim().replace(/\|/g, '\\|')),
        );
        if (rows.length === 0) return '';
        const cols = Math.max(...rows.map((r) => r.length));
        const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => r[i] ?? '');
        const head = `| ${pad(rows[0]).join(' | ')} |`;
        const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
        const body = rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`);
        return `\n\n${[head, sep, ...body].join('\n')}\n\n`;
      }
      default:
        return inner();
    }
  }

  return walk(doc.body)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function docFileToMarkdown(file: File, format: DocFormat): Promise<string> {
  if (format === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    return htmlToMarkdown(result.value);
  }
  const text = await file.text();
  if (format === 'html') return htmlToMarkdown(text);
  return text;
}

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    .replace(/^```.*$/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function buildStandaloneHtml(
  markdown: string,
  metadata: EpubMetadata,
  preset: TypographyPreset,
): string {
  const title = metadata.title?.trim() || 'Document';
  const author = metadata.author?.trim();
  const body = markdownToHtml(markdown);
  const css = getTypographyCss(preset);

  return `<!doctype html>
<html lang="${escapeXml(metadata.language || 'en')}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(title)}</title>
  <style>
${css}
    body { max-width: 72ch; margin: 2.5rem auto; padding: 0 1.25rem; background: #ffffff; }
    .doc-meta { border-bottom: 1px solid #e2e8f0; padding-bottom: 1rem; margin-bottom: 2rem; color: #475569; font-size: 0.92rem; }
    .doc-meta strong { color: #0f172a; }
  </style>
</head>
<body>
  <header class="doc-meta">
    <div><strong>${escapeXml(title)}</strong>${author ? ` · ${escapeXml(author)}` : ''}</div>
  </header>
  <main>
${body}
  </main>
</body>
</html>
`;
}

/**
 * Replaces characters outside WinAnsi encoding so pdf-lib's StandardFonts never throw.
 */
function toWinAnsiSafe(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Generates a crisp, paginated text PDF using pdf-lib.
 */
export async function buildQuickPdf(markdown: string, metadata: EpubMetadata): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const title = toWinAnsiSafe(metadata.title?.trim() || 'File Alchemy Document');
  const author = toWinAnsiSafe(metadata.author?.trim() || '');
  pdfDoc.setTitle(title);
  if (author) pdfDoc.setAuthor(author);
  pdfDoc.setCreator('File Alchemy');

  const bodyFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = 612; // US Letter
  const pageHeight = 792;
  const marginX = 56;
  const marginTop = 64;
  const marginBottom = 56;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  };

  const wrapLine = (text: string, font: typeof bodyFont, size: number, width: number): string[] => {
    const safe = toWinAnsiSafe(text);
    if (!safe.trim()) return [''];
    const words = safe.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) > width) {
          // Break very long token
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) <= width) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  // Title header block
  page.drawText(title, {
    x: marginX,
    y,
    size: 20,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 26;
  if (author) {
    page.drawText(`By ${author}`, {
      x: marginX,
      y,
      size: 11,
      font: bodyFont,
      color: rgb(0.32, 0.36, 0.45),
    });
    y -= 20;
  }
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1.5,
    color: rgb(0.31, 0.27, 0.9),
  });
  y -= 24;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inCode = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inCode = !inCode;
      y -= 4;
      continue;
    }

    if (inCode) {
      const wrapped = wrapLine(rawLine, monoFont, 9.5, maxWidth - 16);
      for (const wl of wrapped) {
        ensureSpace(14);
        page.drawText(wl, {
          x: marginX + 8,
          y,
          size: 9.5,
          font: monoFont,
          color: rgb(0.18, 0.22, 0.32),
        });
        y -= 13;
      }
      continue;
    }

    if (!trimmed) {
      y -= 9;
      continue;
    }

    if (/^(\*{3,}|-{3,}|_{3,})$/.test(trimmed)) {
      ensureSpace(16);
      page.drawLine({
        start: { x: marginX, y },
        end: { x: pageWidth - marginX, y },
        thickness: 0.75,
        color: rgb(0.8, 0.84, 0.9),
      });
      y -= 14;
      continue;
    }

    const heading = rawLine.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const size = level === 1 ? 16 : level === 2 ? 13.5 : 11.5;
      const wrapped = wrapLine(heading[2], boldFont, size, maxWidth);
      y -= level === 1 ? 10 : 6;
      for (const wl of wrapped) {
        ensureSpace(size + 8);
        page.drawText(wl, {
          x: marginX,
          y,
          size,
          font: boldFont,
          color: level === 1 ? rgb(0.31, 0.27, 0.9) : rgb(0.06, 0.09, 0.16),
        });
        y -= size + 5;
      }
      y -= 4;
      continue;
    }

    const cleanText = markdownToPlainText(rawLine);
    const wrapped = wrapLine(cleanText, bodyFont, 10.5, maxWidth);
    for (const wl of wrapped) {
      ensureSpace(15);
      page.drawText(wl, {
        x: marginX,
        y,
        size: 10.5,
        font: bodyFont,
        color: rgb(0.12, 0.16, 0.24),
      });
      y -= 14.5;
    }
  }

  // Footer page numbers
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const label = `${idx + 1} / ${pages.length}`;
    const w = bodyFont.widthOfTextAtSize(label, 8.5);
    p.drawText(label, {
      x: (pageWidth - w) / 2,
      y: 28,
      size: 8.5,
      font: bodyFont,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  return pdfDoc.save();
}

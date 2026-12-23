import JSZip from 'jszip';

export interface ZipEntryInfo {
  name: string;
  isDir: boolean;
  uncompressedSize: number;
  compressedSize: number;
  compressionRatio: number; // 0..100 % saved
  date: Date | null;
  isTextPreviewable: boolean;
  zipObject: JSZip.JSZipObject;
}

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'json', 'yaml', 'yml', 'xml', 'html', 'htm', 'xhtml',
  'css', 'js', 'ts', 'tsx', 'jsx', 'csv', 'tsv', 'sql', 'svg', 'ini', 'toml',
  'log', 'env', 'opf', 'ncx', 'sh', 'py', 'go', 'rs', 'java', 'c', 'h', 'cpp',
]);

function isPreviewableText(filename: string): boolean {
  const base = filename.split('/').pop() ?? '';
  if (base === 'mimetype' || base === 'LICENSE' || base === 'README') return true;
  const dot = base.lastIndexOf('.');
  if (dot < 0) return false;
  return TEXT_EXTENSIONS.has(base.slice(dot + 1).toLowerCase());
}

export async function inspectZipFile(file: File): Promise<{
  entries: ZipEntryInfo[];
  totalUncompressed: number;
  totalCompressed: number;
}> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const entries: ZipEntryInfo[] = [];
  let totalUncompressed = 0;
  let totalCompressed = 0;

  zip.forEach((relativePath, zipObj) => {
    // JSZip internal _data carries uncompressedSize/compressedSize on loaded entries
    const data = (zipObj as unknown as {
      _data?: { uncompressedSize?: number; compressedSize?: number };
    })._data;
    const uncompressedSize = zipObj.dir ? 0 : (data?.uncompressedSize ?? 0);
    const compressedSize = zipObj.dir ? 0 : (data?.compressedSize ?? 0);
    const ratio =
      uncompressedSize > 0
        ? Math.max(0, Math.round((1 - compressedSize / uncompressedSize) * 100))
        : 0;

    if (!zipObj.dir) {
      totalUncompressed += uncompressedSize;
      totalCompressed += compressedSize;
    }

    entries.push({
      name: relativePath,
      isDir: zipObj.dir,
      uncompressedSize,
      compressedSize,
      compressionRatio: ratio,
      date: zipObj.date ?? null,
      isTextPreviewable: !zipObj.dir && isPreviewableText(relativePath),
      zipObject: zipObj,
    });
  });

  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return { entries, totalUncompressed, totalCompressed };
}

export async function extractEntryBytes(entry: ZipEntryInfo): Promise<Uint8Array> {
  return entry.zipObject.async('uint8array');
}

export async function extractEntryText(entry: ZipEntryInfo, maxChars = 60000): Promise<string> {
  const raw = await entry.zipObject.async('string');
  if (raw.length > maxChars) {
    return `${raw.slice(0, maxChars)}\n\n… (truncated at ${maxChars.toLocaleString()} characters)`;
  }
  return raw;
}

export async function packFilesToZip(
  files: { name: string; file: File }[],
  compressionLevel = 6,
  onProgress?: (percent: number) => void,
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const item of files) {
    const data = await item.file.arrayBuffer();
    zip.file(item.name, data, {
      compression: compressionLevel === 0 ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: compressionLevel },
    });
  }

  return zip.generateAsync(
    {
      type: 'uint8array',
      compression: compressionLevel === 0 ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: compressionLevel },
    },
    (meta) => {
      onProgress?.(Math.round(meta.percent));
    },
  );
}

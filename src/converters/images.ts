import { buildIcoFromPngFrames } from './icoBuilder';

export type ImageOutputFormat = 'png' | 'jpeg' | 'webp' | 'ico' | 'base64';

export interface ImageConvertOptions {
  target: ImageOutputFormat;
  quality?: number; // 0.1 .. 1.0 for jpeg/webp
  bgFill?: string; // hex color for jpeg background fill
  maxWidth?: number;
  maxHeight?: number;
}

export interface ImageConvertResult {
  bytes?: Uint8Array;
  dataUrl?: string;
  mime: string;
  extension: string;
  width: number;
  height: number;
  icoSizes?: number[];
}

export interface LoadedImageInfo {
  img: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
}

export function loadImageFromFile(file: File): Promise<LoadedImageInfo> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 512;
      const height = img.naturalHeight || 512;
      resolve({ img, objectUrl, width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error(`Canvas export failed for ${mime}`));
        else resolve(blob);
      },
      mime,
      quality,
    );
  });
}

export async function renderIcoPreviewUrls(
  img: HTMLImageElement,
  sizes: number[] = [16, 32, 48],
): Promise<{ size: number; url: string; png: Uint8Array }[]> {
  const results: { size: number; url: string; png: Uint8Array }[] = [];
  for (const size of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fit preserving aspect ratio centered inside the square icon frame
    const sw = img.naturalWidth || size;
    const sh = img.naturalHeight || size;
    const scale = Math.min(size / sw, size / sh);
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const dx = Math.floor((size - dw) / 2);
    const dy = Math.floor((size - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);

    const blob = await canvasToBlob(canvas, 'image/png');
    const png = new Uint8Array(await blob.arrayBuffer());
    results.push({ size, url: canvas.toDataURL('image/png'), png });
  }
  return results;
}

export async function convertImage(
  img: HTMLImageElement,
  options: ImageConvertOptions,
): Promise<ImageConvertResult> {
  const srcW = img.naturalWidth || 512;
  const srcH = img.naturalHeight || 512;

  if (options.target === 'ico') {
    const sizes = [16, 32, 48];
    const frames = await renderIcoPreviewUrls(img, sizes);
    const ico = buildIcoFromPngFrames(frames.map((f) => ({ width: f.size, height: f.size, png: f.png })));
    return {
      bytes: ico,
      mime: 'image/x-icon',
      extension: 'ico',
      width: 48,
      height: 48,
      icoSizes: sizes,
    };
  }

  let outW = srcW;
  let outH = srcH;
  if (options.maxWidth && outW > options.maxWidth) {
    const s = options.maxWidth / outW;
    outW = Math.round(outW * s);
    outH = Math.max(1, Math.round(outH * s));
  }
  if (options.maxHeight && outH > options.maxHeight) {
    const s = options.maxHeight / outH;
    outH = Math.round(outH * s);
    outW = Math.max(1, Math.round(outW * s));
  }

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable.');

  if (options.target === 'jpeg') {
    ctx.fillStyle = options.bgFill || '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, outW, outH);

  if (options.target === 'base64') {
    const dataUrl = canvas.toDataURL('image/png');
    return {
      dataUrl,
      mime: 'text/plain;charset=utf-8',
      extension: 'txt',
      width: outW,
      height: outH,
    };
  }

  const mimeMap = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  } as const;

  const mime = mimeMap[options.target];
  const quality = options.target === 'png' ? undefined : (options.quality ?? 0.9);
  const blob = await canvasToBlob(canvas, mime, quality);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const dataUrl = canvas.toDataURL(mime, quality);

  return {
    bytes,
    dataUrl,
    mime,
    extension: options.target === 'jpeg' ? 'jpg' : options.target,
    width: outW,
    height: outH,
  };
}

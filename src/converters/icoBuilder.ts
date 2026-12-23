export interface IcoPngFrame {
  width: number;
  height: number;
  png: Uint8Array;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

/**
 * Pure TypeScript binary Windows ICO builder.
 * Packs PNG frames (e.g. 16x16, 32x32, 48x48) into a valid ICONDIR + ICONDIRENTRY + payload buffer.
 */
export function buildIcoFromPngFrames(frames: IcoPngFrame[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one PNG frame is required to build an ICO file.');
  }

  const headerSize = 6;
  const entrySize = 16;
  const dirSize = headerSize + entrySize * frames.length;
  const totalPayload = frames.reduce((sum, f) => sum + f.png.byteLength, 0);
  const out = new Uint8Array(dirSize + totalPayload);
  const view = new DataView(out.buffer);

  // ICONDIR header (6 bytes)
  view.setUint16(0, 0, true); // reserved = 0
  view.setUint16(2, 1, true); // type = 1 (icon)
  view.setUint16(4, frames.length, true); // image count

  let offset = dirSize;
  frames.forEach((frame, idx) => {
    if (frame.width < 1 || frame.width > 256 || frame.height < 1 || frame.height > 256) {
      throw new Error(`Invalid ICO frame dimensions: ${frame.width}x${frame.height}`);
    }
    if (!hasPngSignature(frame.png)) {
      throw new Error(`ICO frame ${idx} does not contain a valid PNG signature.`);
    }

    const base = headerSize + idx * entrySize;
    out[base] = frame.width === 256 ? 0 : frame.width; // width (0 means 256)
    out[base + 1] = frame.height === 256 ? 0 : frame.height; // height (0 means 256)
    out[base + 2] = 0; // color count (0 = no palette)
    out[base + 3] = 0; // reserved
    view.setUint16(base + 4, 1, true); // color planes
    view.setUint16(base + 6, 32, true); // bits per pixel
    view.setUint32(base + 8, frame.png.byteLength, true); // bytes in resource
    view.setUint32(base + 12, offset, true); // offset from start of file

    out.set(frame.png, offset);
    offset += frame.png.byteLength;
  });

  return out;
}

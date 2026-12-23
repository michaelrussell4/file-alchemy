import { describe, expect, it } from 'vitest';
import { buildIcoFromPngFrames, hasPngSignature } from '../src/converters/icoBuilder';

function makeFakePng(seed: number, payloadLen: number): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const bytes = new Uint8Array(sig.length + payloadLen);
  bytes.set(sig, 0);
  for (let i = sig.length; i < bytes.length; i++) {
    bytes[i] = (seed + i) & 0xff;
  }
  return bytes;
}

describe('icoBuilder', () => {
  it('writes valid ICONDIR header, ICONDIRENTRY offsets, and PNG payloads for 16/32/48', () => {
    const f16 = makeFakePng(1, 20);
    const f32 = makeFakePng(2, 40);
    const f48 = makeFakePng(3, 60);

    const ico = buildIcoFromPngFrames([
      { width: 16, height: 16, png: f16 },
      { width: 32, height: 32, png: f32 },
      { width: 48, height: 48, png: f48 },
    ]);

    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);

    // ICONDIR header: 0, 0, 1, 0, count(LE16)
    expect(ico[0]).toBe(0);
    expect(ico[1]).toBe(0);
    expect(ico[2]).toBe(1);
    expect(ico[3]).toBe(0);
    expect(view.getUint16(4, true)).toBe(3);

    const expectedSizes = [16, 32, 48];
    const expectedFrames = [f16, f32, f48];
    let runningOffset = 6 + 16 * 3;

    expectedFrames.forEach((frame, idx) => {
      const entryBase = 6 + idx * 16;
      expect(ico[entryBase]).toBe(expectedSizes[idx]);
      expect(ico[entryBase + 1]).toBe(expectedSizes[idx]);
      expect(view.getUint16(entryBase + 4, true)).toBe(1); // planes
      expect(view.getUint16(entryBase + 6, true)).toBe(32); // bpp

      const byteLen = view.getUint32(entryBase + 8, true);
      const offset = view.getUint32(entryBase + 12, true);
      expect(byteLen).toBe(frame.byteLength);
      expect(offset).toBe(runningOffset);

      const embedded = ico.slice(offset, offset + byteLen);
      expect(hasPngSignature(embedded)).toBe(true);
      expect(embedded).toEqual(frame);

      runningOffset += frame.byteLength;
    });

    expect(ico.byteLength).toBe(runningOffset);
  });

  it('encodes 256px dimensions as 0 byte per ICO spec', () => {
    const f256 = makeFakePng(9, 16);
    const ico = buildIcoFromPngFrames([{ width: 256, height: 256, png: f256 }]);
    expect(ico[6]).toBe(0);
    expect(ico[7]).toBe(0);
  });

  it('rejects non-PNG frame bytes or empty frame lists', () => {
    expect(() => buildIcoFromPngFrames([])).toThrow();
    expect(() =>
      buildIcoFromPngFrames([{ width: 16, height: 16, png: new Uint8Array([1, 2, 3, 4]) }]),
    ).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { sniff } from '../../scripts/move-public-photos.mjs';

// Cutover: old public photos move to the private bucket only when their bytes are an image.
describe('moving the old public photos', () => {
  it('reads the type from the bytes', () => {
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ ext: 'jpg', type: 'image/jpeg' });
    expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toEqual({ ext: 'png', type: 'image/png' });
    expect(sniff(new TextEncoder().encode('RIFF0000WEBPVP8 '))).toEqual({ ext: 'webp', type: 'image/webp' });
  });
  it('refuses anything else, whatever its name says', () => {
    expect(sniff(new TextEncoder().encode('<svg onload="x"></svg>'))).toBeNull();
    expect(sniff(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
    expect(sniff(new Uint8Array([]))).toBeNull();
  });
});

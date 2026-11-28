import wawoff2 from 'wawoff2';

/** Compress a TTF/OTF buffer to WOFF2. The font data itself is untouched (no subsetting). */
export async function toWoff2(buffer) {
  const out = await wawoff2.compress(buffer);
  if (!out || out.length === 0) throw new Error('WOFF2 compression failed');
  return Buffer.from(out);
}

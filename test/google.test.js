import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGoogleCss, fetchGoogleFonts, buildGoogleCss } from '../src/google.js';

const face = (subset, weight, file, range) => `/* ${subset} */
@font-face {
  font-family: 'Cairo';
  font-style: normal;
  font-weight: ${weight};
  font-display: swap;
  src: url(https://fonts.gstatic.com/s/cairo/v28/${file}.woff2) format('woff2');
  unicode-range: ${range};
}
`;
const AR = 'U+0600-06FF, U+0750-077F, U+FE70-FE74';
const LAT = 'U+0000-00FF, U+0131';

// Static family: a different file per weight.
const STATIC_CSS =
  face('arabic', 400, 'ar400', AR) + face('latin', 400, 'la400', LAT) +
  face('arabic', 700, 'ar700', AR) + face('latin', 700, 'la700', LAT);
// Variable family: Google repeats the same file for every weight.
const SHARED_CSS =
  face('arabic', 400, 'arVar', AR) + face('latin', 400, 'laVar', LAT) +
  face('arabic', 700, 'arVar', AR) + face('latin', 700, 'laVar', LAT);

function fakeFetch(css) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.startsWith('https://fonts.googleapis.com/')) return new Response(css);
    return new Response(Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(64)]));
  };
  return { impl, calls };
}
const LINK = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap';

test('parses Google CSS blocks', () => {
  const faces = parseGoogleCss(STATIC_CSS);
  assert.equal(faces.length, 4);
  assert.deepEqual(
    { subset: faces[0].subset, family: faces[0].family, weight: faces[0].weight, style: faces[0].style },
    { subset: 'arabic', family: 'Cairo', weight: '400', style: 'normal' },
  );
  assert.equal(faces[0].unicodeRange, AR);
});

test('static family: one file per weight and subset, local CSS', async () => {
  const { impl, calls } = fakeFetch(STATIC_CSS);
  const { files, faces } = await fetchGoogleFonts(LINK, { fetchImpl: impl });
  assert.deepEqual(files.map((f) => f.fileName).sort(), [
    'cairo-400-arabic.woff2', 'cairo-400-latin.woff2',
    'cairo-700-arabic.woff2', 'cairo-700-latin.woff2',
  ]);
  assert.match(calls[0].opts.headers['User-Agent'], /Chrome/);
  const css = buildGoogleCss(faces, 'swap');
  assert.ok(!css.includes('gstatic.com'), 'CSS must not point at Google');
  assert.ok(css.includes("url('cairo-700-arabic.woff2') format('woff2')"));
  assert.ok(css.includes(`unicode-range: ${AR};`));
  assert.equal((css.match(/@font-face/g) || []).length, 4);
});

test('variable family: shared file downloaded once', async () => {
  const { impl, calls } = fakeFetch(SHARED_CSS);
  const { files, faces } = await fetchGoogleFonts(LINK, { fetchImpl: impl });
  assert.deepEqual(files.map((f) => f.fileName).sort(), [
    'cairo-variable-arabic.woff2', 'cairo-variable-latin.woff2',
  ]);
  assert.equal(calls.length, 3); // 1 CSS + 2 fonts
  // The two weights collapse into one rule per file, with a weight range.
  assert.equal(faces.length, 2);
  assert.deepEqual(faces.map((f) => f.weight), ['400 700', '400 700']);
  const css = buildGoogleCss(faces, 'swap');
  assert.equal((css.match(/@font-face/g) || []).length, 2);
  assert.ok(css.includes('font-weight: 400 700;'));
});

test('static family keeps one rule per weight (nothing to merge)', async () => {
  const { impl } = fakeFetch(STATIC_CSS);
  const { faces } = await fetchGoogleFonts(LINK, { fetchImpl: impl });
  assert.deepEqual(faces.map((f) => f.weight), ['400', '400', '700', '700']);
});

test('--subsets keeps only the chosen scripts', async () => {
  const { impl } = fakeFetch(STATIC_CSS);
  const { files } = await fetchGoogleFonts(LINK, { fetchImpl: impl, subsets: ['arabic'] });
  assert.deepEqual(files.map((f) => f.fileName).sort(), ['cairo-400-arabic.woff2', 'cairo-700-arabic.woff2']);
  await assert.rejects(
    fetchGoogleFonts(LINK, { fetchImpl: impl, subsets: ['thai'] }),
    /Available: arabic, latin/,
  );
});

test('rejects links that are not Google Fonts embed links', async () => {
  const { impl } = fakeFetch(STATIC_CSS);
  await assert.rejects(fetchGoogleFonts('https://example.com/font.css', { fetchImpl: impl }), /Only Google Fonts/);
  await assert.rejects(fetchGoogleFonts('http://fonts.googleapis.com/css2?family=Cairo', { fetchImpl: impl }), /Only Google Fonts/);
  await assert.rejects(fetchGoogleFonts('https://fonts.google.com/specimen/Cairo', { fetchImpl: impl }), /embed link/);
});

test('refuses font files hosted outside fonts.gstatic.com', async () => {
  const { impl } = fakeFetch(STATIC_CSS.replaceAll('fonts.gstatic.com', 'evil.example'));
  await assert.rejects(fetchGoogleFonts(LINK, { fetchImpl: impl }), /Unexpected font host/);
});

test('refuses a download that is not WOFF2', async () => {
  const impl = async (url) =>
    url.includes('googleapis') ? new Response(STATIC_CSS) : new Response('<html>nope</html>');
  await assert.rejects(fetchGoogleFonts(LINK, { fetchImpl: impl }), /not WOFF2/);
});

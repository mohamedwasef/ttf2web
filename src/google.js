// Self-host a Google Fonts family: download the WOFF2 files Google serves and
// rewrite its CSS to point at local files. Google already ships WOFF2 split by
// script (arabic, latin, ...) with unicode-range, so nothing is re-encoded.

const CSS_HOST = 'fonts.googleapis.com';
const FILE_HOST = 'fonts.gstatic.com';

// A modern browser UA makes Google answer with WOFF2 + unicode-range subsets.
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .toLowerCase() || 'font';

export function isUrl(input) {
  return /^https?:\/\//i.test(input);
}

function checkCssUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error(`Not a valid link: ${input}`);
  }
  if (url.hostname === 'fonts.google.com') {
    throw new Error(
      'That is the font page link. Use the embed link instead: on Google Fonts press "Get font" → "Get embed code" and copy the https://fonts.googleapis.com/css2?... link.',
    );
  }
  if (url.protocol !== 'https:' || url.hostname !== CSS_HOST) {
    throw new Error(
      `Only Google Fonts links are supported (https://${CSS_HOST}/css2?family=...).`,
    );
  }
  return url;
}

/** Parse Google's CSS into one entry per @font-face block. */
export function parseGoogleCss(css) {
  const faces = [];
  const re = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const body = m[2];
    const get = (prop) => {
      const r = new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);?`, 'i').exec(body);
      return r ? r[1].trim() : null;
    };
    const src = get('src') || '';
    const urlMatch = /url\(\s*['"]?([^'")]+)['"]?\s*\)\s*format\(\s*['"]?woff2['"]?\s*\)/i.exec(src);
    if (!urlMatch) continue; // not WOFF2: ignore
    const family = (get('font-family') || 'Font').replace(/^['"]|['"]$/g, '');
    faces.push({
      subset: m[1] ? slugify(m[1]) : null,
      family,
      style: (get('font-style') || 'normal').split(/\s+/)[0],
      weight: get('font-weight') || '400',
      stretch: get('font-stretch'),
      unicodeRange: get('unicode-range'),
      url: urlMatch[1],
    });
  }
  return faces;
}

async function get(fetchImpl, url, headers) {
  let res;
  try {
    res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(30000) });
  } catch (err) {
    throw new Error(`Could not reach ${new URL(url).hostname} (${err.cause?.code || err.message})`);
  }
  if (!res.ok) {
    throw new Error(
      res.status === 400
        ? 'Google Fonts rejected the link (400). Check the family name and weights.'
        : `Download failed (${res.status}) for ${url}`,
    );
  }
  return res;
}

/**
 * @returns {{ files: {fileName, data}[], faces: object[] }}
 * faces carry the local fileName for CSS generation.
 */
export async function fetchGoogleFonts(input, { subsets = null, fetchImpl = fetch } = {}) {
  const url = checkCssUrl(input);
  const css = await (await get(fetchImpl, url.href, { 'User-Agent': UA })).text();
  let faces = parseGoogleCss(css);
  if (faces.length === 0) throw new Error('No WOFF2 fonts found in the Google Fonts response.');

  if (subsets) {
    const available = [...new Set(faces.map((f) => f.subset).filter(Boolean))];
    faces = faces.filter((f) => !f.subset || subsets.includes(f.subset));
    if (faces.length === 0) {
      throw new Error(
        `No subset matched "${subsets.join(',')}". Available: ${available.join(', ')}`,
      );
    }
  }

  // Google may serve one (variable) file for several weights: download it once.
  const weightsByUrl = new Map();
  for (const f of faces) {
    if (!weightsByUrl.has(f.url)) weightsByUrl.set(f.url, new Set());
    weightsByUrl.get(f.url).add(f.weight);
  }

  const nameByUrl = new Map();
  const used = new Set();
  const files = [];

  for (const f of faces) {
    if (!nameByUrl.has(f.url)) {
      const fileUrl = new URL(f.url);
      if (fileUrl.protocol !== 'https:' || fileUrl.hostname !== FILE_HOST) {
        throw new Error(`Unexpected font host in Google response: ${fileUrl.hostname}`);
      }
      const shared = weightsByUrl.get(f.url).size > 1 || f.weight.includes(' ');
      const parts = [slugify(f.family), shared ? 'variable' : f.weight];
      if (f.style !== 'normal') parts.push(f.style);
      if (f.subset) parts.push(f.subset);
      let name = parts.join('-');
      for (let i = 2; used.has(name); i++) name = `${parts.join('-')}-${i}`;
      used.add(name);

      const data = Buffer.from(await (await get(fetchImpl, f.url, {})).arrayBuffer());
      if (data.subarray(0, 4).toString('latin1') !== 'wOF2') {
        throw new Error(`Downloaded file is not WOFF2: ${f.url}`);
      }
      const fileName = `${name}.woff2`;
      nameByUrl.set(f.url, fileName);
      files.push({ fileName, data });
    }
    f.fileName = nameByUrl.get(f.url);
  }

  return { files, faces: mergeSharedFaces(faces) };
}

/**
 * Google lists one rule per weight even when a variable font serves them all
 * from the same file. Merge those into a single rule with a weight range:
 * less CSS, and the weights in between start working.
 */
export function mergeSharedFaces(faces) {
  const groups = new Map();
  for (const f of faces) {
    const key = [f.family, f.style, f.stretch, f.subset, f.unicodeRange, f.fileName].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return [...groups.values()].map((group) => {
    const single = group.every((f) => /^\d+$/.test(f.weight));
    if (group.length === 1 || !single) return group[0];
    const weights = group.map((f) => Number(f.weight));
    return { ...group[0], weight: `${Math.min(...weights)} ${Math.max(...weights)}` };
  });
}

const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function buildGoogleCss(faces, display = 'swap') {
  const rules = faces.map((f) => {
    const lines = [
      `  font-family: ${quote(f.family)};`,
      `  src: url('${encodeURI(f.fileName)}') format('woff2');`,
      `  font-weight: ${f.weight};`,
      `  font-style: ${f.style};`,
    ];
    if (f.stretch) lines.push(`  font-stretch: ${f.stretch};`);
    lines.push(`  font-display: ${display};`);
    if (f.unicodeRange) lines.push(`  unicode-range: ${f.unicodeRange};`);
    return `${f.subset ? `/* ${f.subset} */\n` : ''}@font-face {\n${lines.join('\n')}\n}`;
  });
  return `/* Generated by ttf2web from Google Fonts (self-hosted) */\n\n${rules.join('\n\n')}\n`;
}

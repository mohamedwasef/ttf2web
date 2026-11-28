import fs from 'node:fs/promises';
import path from 'node:path';
import { readFont } from './read-font.js';
import { toWoff2 } from './convert.js';
import { buildCss, buildPreload } from './css.js';
import { buildDemo } from './demo.js';
import { isUrl, fetchGoogleFonts, buildGoogleCss } from './google.js';

const HELP = `
ttf2web — TTF/OTF to WOFF2 + ready @font-face CSS + demo page

Usage
  npx ttf2web [input] [options]

  input            A folder of fonts, a single .ttf/.otf file (default: .),
                   or a Google Fonts embed link to self-host:
                   "https://fonts.googleapis.com/css2?family=Cairo:wght@400;700"

Options
  -o, --out <dir>      Output folder (default: <input>/webfonts,
                       or ./webfonts for a Google Fonts link)
  -s, --subsets <list> Google Fonts only: keep these subsets, e.g. arabic,latin
                       (default: all)
  -d, --display <val>  font-display value (default: swap)
      --no-demo        Skip demo.html
  -h, --help           Show this help
  -v, --version        Show version

Output (all in one folder)
  *.woff2      converted fonts
  fonts.css    @font-face rules, one per file
  demo.html    preview + copy-ready linking code
`;

const FONT_EXT = new Set(['.ttf', '.otf']);
const DISPLAY = new Set(['auto', 'block', 'swap', 'fallback', 'optional']);

function parseArgs(argv) {
  const opts = { input: '.', out: null, display: 'swap', demo: true, subsets: null };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-v' || a === '--version') opts.version = true;
    else if (a === '--no-demo') opts.demo = false;
    else if (a === '-o' || a === '--out') opts.out = argv[++i];
    else if (a === '-d' || a === '--display') opts.display = argv[++i];
    else if (a === '-s' || a === '--subsets') {
      opts.subsets = (argv[++i] || '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      if (opts.subsets.length === 0) throw new Error('--subsets needs a list, e.g. arabic,latin');
    }
    else if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    else rest.push(a);
  }
  if (rest.length > 1) throw new Error('Pass one input: a folder or a single font file.');
  if (rest.length === 1) opts.input = rest[0];
  if (!DISPLAY.has(opts.display)) {
    throw new Error(`Invalid --display "${opts.display}". Use: ${[...DISPLAY].join(', ')}`);
  }
  return opts;
}

async function collect(input) {
  const stat = await fs.stat(input).catch(() => null);
  if (!stat) throw new Error(`Not found: ${input}`);
  if (stat.isFile()) {
    if (!FONT_EXT.has(path.extname(input).toLowerCase())) {
      throw new Error('Input file must be .ttf or .otf');
    }
    return { files: [input], baseDir: path.dirname(input) };
  }
  const names = await fs.readdir(input);
  const files = names
    .filter((n) => FONT_EXT.has(path.extname(n).toLowerCase()))
    .sort()
    .map((n) => path.join(input, n));
  return { files, baseDir: input };
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function uniqueName(base, used) {
  let name = base;
  let i = 2;
  while (used.has(name)) name = `${base}-${i++}`;
  used.add(name);
  return name;
}

export async function run(argv) {
  const opts = parseArgs(argv);
  if (opts.help) return console.log(HELP);
  if (opts.version) {
    const pkg = JSON.parse(
      await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'),
    );
    return console.log(pkg.version);
  }

  if (isUrl(opts.input)) return runGoogle(opts);
  if (opts.subsets) throw new Error('--subsets only works with a Google Fonts link.');

  const { files, baseDir } = await collect(opts.input);
  if (files.length === 0) {
    throw new Error(`No .ttf or .otf files in ${path.resolve(opts.input)}`);
  }
  const outDir = path.resolve(opts.out ?? path.join(baseDir, 'webfonts'));
  await fs.mkdir(outDir, { recursive: true });

  const fonts = [];
  const skipped = [];
  const used = new Set();

  for (const file of files) {
    try {
      const source = await fs.readFile(file);
      const meta = readFont(source);
      const woff2 = await toWoff2(source);
      const fileName = `${uniqueName(meta.slug, used)}.woff2`;
      await fs.writeFile(path.join(outDir, fileName), woff2);
      fonts.push({
        ...meta,
        source: path.basename(file),
        fileName,
        sizeBefore: source.length,
        sizeAfter: woff2.length,
      });
    } catch (err) {
      skipped.push({ file: path.basename(file), reason: err.message });
    }
  }

  if (fonts.length === 0) {
    const why = skipped.map((s) => `  ${s.file}: ${s.reason}`).join('\n');
    throw new Error(`Nothing converted.\n${why}`);
  }

  fonts.sort(
    (a, b) =>
      a.family.localeCompare(b.family) ||
      a.sortWeight - b.sortWeight ||
      Number(a.italic) - Number(b.italic),
  );

  const css = buildCss(fonts, opts.display);
  await fs.writeFile(path.join(outDir, 'fonts.css'), css);
  if (opts.demo) {
    await fs.writeFile(
      path.join(outDir, 'demo.html'),
      buildDemo(fonts, css, buildPreload(fonts)),
    );
  }

  // Report
  const w = Math.max(...fonts.map((f) => f.fileName.length), 4);
  console.log('');
  for (const f of fonts) {
    const saved = Math.round((1 - f.sizeAfter / f.sizeBefore) * 100);
    console.log(
      `  ${f.fileName.padEnd(w)}  ${kb(f.sizeBefore).padStart(10)} -> ${kb(
        f.sizeAfter,
      ).padStart(10)}  -${saved}%`,
    );
  }
  const before = fonts.reduce((s, f) => s + f.sizeBefore, 0);
  const after = fonts.reduce((s, f) => s + f.sizeAfter, 0);
  console.log(
    `\n  ${fonts.length} font(s): ${kb(before)} -> ${kb(after)}  (-${Math.round(
      (1 - after / before) * 100,
    )}%)`,
  );
  for (const s of skipped) console.log(`  skipped ${s.file}: ${s.reason}`);
  const flagged = fonts.filter((f) => f.notes.length);
  if (flagged.length) {
    console.log('\n  Notes');
    for (const f of flagged) {
      console.log(`  ${f.source}`);
      for (const n of f.notes) console.log(`    - ${n}`);
    }
  }
  console.log(`\n  Output: ${outDir}`);
  console.log(`  Link it: <link rel="stylesheet" href="fonts.css">\n`);
}

async function runGoogle(opts) {
  console.log('\n  Downloading from Google Fonts...');
  const { files, faces } = await fetchGoogleFonts(opts.input, { subsets: opts.subsets });

  const outDir = path.resolve(opts.out ?? 'webfonts');
  await fs.mkdir(outDir, { recursive: true });
  const sizeOf = new Map();
  for (const f of files) {
    await fs.writeFile(path.join(outDir, f.fileName), f.data);
    sizeOf.set(f.fileName, f.data.length);
  }

  const css = buildGoogleCss(faces, opts.display);
  await fs.writeFile(path.join(outDir, 'fonts.css'), css);

  if (opts.demo) {
    // One preview card per set of files. A variable font serves several weights
    // from the same files, so those weights share one card and are counted once.
    const fileSets = new Map();
    for (const f of faces) {
      const key = `${f.family}|${f.weight}|${f.style}`;
      if (!fileSets.has(key)) fileSets.set(key, { face: f, fileNames: new Set(), subsets: new Set() });
      fileSets.get(key).fileNames.add(f.fileName);
      if (f.subset) fileSets.get(key).subsets.add(f.subset);
    }
    const groups = new Map();
    for (const g of fileSets.values()) {
      const key = `${g.face.family}|${g.face.style}|${[...g.fileNames].sort().join(',')}`;
      if (!groups.has(key)) groups.set(key, { ...g, weightList: [] });
      groups.get(key).weightList.push(g.face.weight);
    }
    const demoFonts = [...groups.values()].map(({ face, fileNames, subsets, weightList }) => {
      const isRange = weightList.some((w) => w.includes(' '));
      const weights = isRange ? null : weightList.map(Number).sort((a, b) => a - b);
      return {
        family: face.family,
        subfamily: [...subsets].join(', '),
        weight: isRange ? weightList[0] : String(weights[0]),
        weights,
        sortWeight: Number(weightList[0].split(' ')[0]),
        italic: face.style !== 'normal',
        variable: isRange || weightList.length > 1,
        arabic: subsets.has('arabic'),
        fileName: fileNames.size === 1 ? [...fileNames][0] : `${fileNames.size} files`,
        source: 'Google Fonts',
        sizeBefore: null,
        sizeAfter: [...fileNames].reduce((sum, n) => sum + sizeOf.get(n), 0),
      };
    });
    // Preload the script the page most likely uses first: Arabic if present, else Latin.
    const upright = faces.filter((f) => f.style === 'normal');
    const pool = upright.length ? upright : faces;
    const main =
      pool.find((f) => f.subset === 'arabic') || pool.find((f) => f.subset === 'latin') || pool[0];
    const preload = `<link rel="preload" href="${encodeURI(
      main.fileName,
    )}" as="font" type="font/woff2" crossorigin>`;
    const total = files.reduce((s, f) => s + f.data.length, 0);
    await fs.writeFile(
      path.join(outDir, 'demo.html'),
      buildDemo(demoFonts, css, preload, { totalBytes: total, fileCount: files.length }),
    );
  }

  const w = Math.max(...files.map((f) => f.fileName.length));
  console.log('');
  for (const f of files) console.log(`  ${f.fileName.padEnd(w)}  ${kb(f.data.length).padStart(10)}`);
  const total = files.reduce((s, f) => s + f.data.length, 0);
  const families = [...new Set(faces.map((f) => f.family))].join(', ');
  console.log(`\n  ${families}: ${files.length} file(s), ${kb(total)} — now self-hosted`);
  console.log(`\n  Output: ${outDir}`);
  console.log(`  Link it: <link rel="stylesheet" href="fonts.css">\n`);
}

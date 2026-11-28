import * as fontkit from 'fontkit';
import { fontNotes } from './checks.js';

const WEIGHT_NAMES = [
  [/\b(thin|hairline)\b/i, 100],
  [/\b(extra|ultra)[\s-]?light\b/i, 200],
  [/\blight\b/i, 300],
  [/\b(medium)\b/i, 500],
  [/\b(semi|demi)[\s-]?bold\b/i, 600],
  [/\b(extra|ultra)[\s-]?bold\b/i, 800],
  [/\b(black|heavy)\b/i, 900],
  [/\bbold\b/i, 700],
];

const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .toLowerCase() || 'font';

function staticWeight(font, subfamily) {
  const os2 = font['OS/2']?.usWeightClass;
  if (os2 >= 1 && os2 <= 1000) return os2;
  for (const [re, w] of WEIGHT_NAMES) if (re.test(subfamily)) return w;
  return 400;
}

/** Read what @font-face needs from the font's own tables. */
export function readFont(buffer) {
  let font;
  try {
    font = fontkit.create(buffer);
  } catch {
    throw new Error('not a readable TTF/OTF file');
  }
  if (font.fonts) throw new Error('font collections (.ttc) are not supported');

  // Name ID 17 carries the real style ("Light"); ID 2 is limited to Regular/Bold/Italic.
  const subfamily =
    font.name?.records?.preferredSubfamily?.en || font.subfamilyName || 'Regular';
  // Prefer the typographic family (name ID 16) so all weights share one family name.
  const family =
    font.name?.records?.preferredFamily?.en ||
    font.familyName ||
    font.fullName ||
    'Font';

  const axes = font.variationAxes || {};
  const wght = axes.wght;
  const variable = Object.keys(axes).length > 0;

  const fsSelection = font['OS/2']?.fsSelection;
  const italic =
    Boolean(fsSelection?.italic) ||
    (font.italicAngle ?? 0) !== 0 ||
    /italic|oblique/i.test(subfamily);

  let weight; // CSS value
  let sortWeight;
  if (wght && wght.min !== wght.max) {
    weight = `${Math.round(wght.min)} ${Math.round(wght.max)}`;
    sortWeight = wght.min;
  } else {
    sortWeight = staticWeight(font, subfamily);
    weight = String(sortWeight);
  }

  const slugParts = [slugify(family)];
  slugParts.push(variable && wght ? 'variable' : String(sortWeight));
  if (italic) slugParts.push('italic');

  const has = (cp) => font.hasGlyphForCodePoint(cp);
  const arabic = has(0x0627) && has(0x0645);

  return {
    family,
    subfamily,
    weight,
    sortWeight,
    italic,
    variable,
    arabic,
    notes: fontNotes({ fsType: font['OS/2']?.fsType, arabic, has }),
    slug: slugParts.join('-'),
  };
}

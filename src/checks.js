// Pre-flight checks. They only report: nothing here changes the font.

const DIGITS = [0x0660, 0x0661, 0x0662, 0x0663, 0x0664, 0x0665, 0x0666, 0x0667, 0x0668, 0x0669];
const TASHKEEL = [0x064b, 0x064c, 0x064d, 0x064e, 0x064f, 0x0650, 0x0651, 0x0652];
const PERSIAN_URDU = [0x067e, 0x0686, 0x0698, 0x06af];
const LATIN = [0x41, 0x61, 0x5a, 0x7a];

/**
 * Licence flag stored in the font (OS/2 fsType). It is the foundry's hint,
 * not a legal ruling: a font can still be licensed for the web by contract.
 */
export function licenceNote(fsType) {
  if (fsType?.noEmbedding) {
    return 'Licence flag: embedding is restricted. Check the licence before using this font on a website.';
  }
  if (fsType?.bitmapOnly) {
    return 'Licence flag: bitmap embedding only. Check the licence before using this font on a website.';
  }
  return null;
}

/** What an Arabic font is missing. `has` is a (codePoint) => boolean lookup. */
export function arabicNotes(has) {
  const notes = [];
  const all = (list) => list.every(has);
  if (!all(DIGITS)) notes.push('No Arabic-Indic digits (٠-٩): numbers typed that way will use a fallback font.');
  if (!all(TASHKEEL)) notes.push('Tashkeel (diacritics) is incomplete: vowelled text may use a fallback font.');
  if (!all(PERSIAN_URDU)) notes.push('No Persian/Urdu letters (پ چ ژ گ).');
  if (!all(LATIN)) notes.push('Latin letters are missing or incomplete: English text may use a fallback font.');
  return notes;
}

export function fontNotes({ fsType, arabic, has }) {
  const notes = [];
  const licence = licenceNote(fsType);
  if (licence) notes.push(licence);
  if (arabic) notes.push(...arabicNotes(has));
  return notes;
}

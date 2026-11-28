import test from 'node:test';
import assert from 'node:assert/strict';
import { licenceNote, arabicNotes, fontNotes } from '../src/checks.js';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const lookup = (points) => {
  const set = new Set(points);
  return (cp) => set.has(cp);
};
const FULL = [...range(0x0600, 0x06ff), ...range(0x41, 0x7a)];

test('licence: open fonts raise nothing, restricted fonts are flagged', () => {
  assert.equal(licenceNote({ noEmbedding: false, bitmapOnly: false }), null);
  assert.equal(licenceNote(undefined), null);
  assert.match(licenceNote({ noEmbedding: true }), /embedding is restricted/);
  assert.match(licenceNote({ bitmapOnly: true }), /bitmap embedding only/);
});

test('arabic: a complete font raises nothing', () => {
  assert.deepEqual(arabicNotes(lookup(FULL)), []);
});

test('arabic: each gap is reported', () => {
  const without = (drop) => lookup(FULL.filter((cp) => !drop.includes(cp)));
  assert.match(arabicNotes(without(range(0x0660, 0x0669)))[0], /Arabic-Indic digits/);
  assert.match(arabicNotes(without([0x0651]))[0], /Tashkeel/);
  assert.match(arabicNotes(without([0x06af]))[0], /Persian\/Urdu/);
  assert.match(arabicNotes(without(range(0x41, 0x7a)))[0], /Latin letters are missing/);
});

test('non-Arabic fonts get no Arabic notes', () => {
  assert.deepEqual(fontNotes({ fsType: {}, arabic: false, has: () => false }), []);
  assert.equal(fontNotes({ fsType: { noEmbedding: true }, arabic: false, has: () => false }).length, 1);
});

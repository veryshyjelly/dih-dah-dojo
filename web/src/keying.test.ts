import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode } from './keying';
const alphabet = [
  { symbol: 'E', pattern: '.' },
  { symbol: 'T', pattern: '-' },
  { symbol: 'A', pattern: '.-' },
  { symbol: '?', pattern: '..--..' },
];
test('midpoint ties choose the longer mark or gap, without guessing unknowns', () => {
  const send = (gap: number) =>
    decode(
      [
        { start: 0, end: 199 },
        { start: 199 + gap, end: 399 + gap },
      ],
      12,
      alphabet,
    );
  assert.equal(send(199).text, 'A');
  assert.equal(send(200).text, 'ET');
  assert.equal(send(500).text, 'E T');
  assert.equal(decode([], 12, alphabet).text, '');
  assert.equal(
    decode(
      [
        { start: 0, end: 99 },
        { start: 110, end: 190 },
      ],
      12,
      alphabet,
    ).text,
    '□',
  );
});
import { ideal, rhythm } from './keying';
test('rhythm lanes include all gap classes and compare only exact structures', () => {
  const pattern = ideal('AE T', alphabet);
  assert.equal(pattern, '.- . / -');
  const marks = [
    { start: 0, end: 130 },
    { start: 230, end: 530 },
    { start: 830, end: 930 },
    { start: 1630, end: 1930 },
  ];
  const r = rhythm(marks, 100, pattern);
  assert.deepEqual(r.expected, [1, 1, 3, 3, 1, 7, 3]);
  assert.equal(r.rows.length, 5);
  assert.ok(Math.abs(r.rows[0].mean - 115) < 1e-9);
  assert.deepEqual(rhythm(marks.slice(1), 100, pattern).rows, []);
  assert.deepEqual(rhythm(marks, 100, '.. . / -').rows, []);
});

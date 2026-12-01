import test from 'node:test';
import assert from 'node:assert/strict';

// Imports compiled output, so run `npm run build` before this test.
import { parseAlbumItems } from '../dist/nodes/OpenWa/albumItems.js';

const photoA = { url: 'https://example.test/a.jpg' };
const photoB = { url: 'https://example.test/b.jpg' };

test('parses a JSON-string array of two photos', () => {
  assert.deepEqual(parseAlbumItems(JSON.stringify([photoA, photoB])), [photoA, photoB]);
});

test('passes an already-parsed array through', () => {
  const arr = [photoA, { base64: 'AAAA', mimetype: 'image/png', caption: 'two', filename: 'b.png' }];
  assert.equal(parseAlbumItems(arr), arr);
});

test('accepts exactly 2 and exactly 30 photos', () => {
  assert.equal(parseAlbumItems([photoA, photoB]).length, 2);
  const thirty = Array.from({ length: 30 }, () => photoA);
  assert.equal(parseAlbumItems(thirty).length, 30);
});

test('lets base64 data win over a placeholder url, with or without a data URI prefix', () => {
  const items = [
    photoA,
    { url: 'not-a-url', base64: 'AAAA', mimetype: 'image/png' },
    { url: 'placeholder', base64: 'data:image/jpeg;base64,AAAA', mimetype: 'image/jpeg' },
  ];
  assert.equal(parseAlbumItems(items), items);
});

test('accepts emoji filenames and captions at the server character caps', () => {
  const items = [
    { ...photoA, filename: '\u{1F4F7}'.repeat(255) },
    { ...photoB, caption: '\u{1F4F7}'.repeat(1024) },
  ];
  assert.equal(parseAlbumItems(items), items);
});

test('accepts null on optional fields and application/octet-stream placeholder on URL items', () => {
  const items = [
    { url: 'https://example.test/a.jpg', caption: null, filename: null, base64: null, mimetype: null },
    { url: null, base64: 'AAAA', mimetype: 'image/png', caption: null },
    { url: 'https://example.test/c.jpg', mimetype: 'application/octet-stream' },
  ];
  assert.equal(parseAlbumItems(items), items);
});

test('accepts finite numeric caption and filename matching OpenWA ToStrictString', () => {
  const items = [
    { ...photoA, caption: 10042, filename: 0 },
    { ...photoB, caption: 0, filename: 99 },
  ];
  assert.equal(parseAlbumItems(items), items);
});

test('rejects invalid or blank JSON strings', () => {
  for (const bad of ['{not json', '', '   ']) {
    assert.throws(
      () => parseAlbumItems(bad),
      (error) => error instanceof Error && !(error instanceof TypeError) && /Photos must be valid JSON/.test(error.message),
    );
  }
});

for (const bad of ['{"url":"https://example.test/a.jpg"}', '42', '"text"', null, undefined]) {
  test(`rejects a non-array input (${JSON.stringify(bad)})`, () => {
    assert.throws(() => parseAlbumItems(bad), /Photos must be a JSON array/);
  });
}

test('rejects fewer than 2 photos', () => {
  assert.throws(() => parseAlbumItems('[]'), /between 2 and 30 photos/);
  assert.throws(() => parseAlbumItems([photoA]), /between 2 and 30 photos/);
});

test('rejects more than 30 photos', () => {
  const big = Array.from({ length: 31 }, () => photoA);
  assert.throws(() => parseAlbumItems(big), /between 2 and 30 photos/);
});

for (const badItem of [null, 'https://example.test/a.jpg', 42, true, [photoA]]) {
  test(`rejects a non-object album item (${JSON.stringify(badItem)})`, () => {
    assert.throws(
      () => parseAlbumItems([photoA, badItem]),
      /Album photo 2 must be a JSON object/,
    );
  });
}

for (const [label, item, pattern] of [
  ['neither url nor base64', { caption: 'missing' }, /Album photo 2 must provide either url or base64/],
  ['empty data URI prefix with no url', { base64: 'data:image/jpeg;base64,', mimetype: 'image/jpeg' }, /Album photo 2 must provide either url or base64/],
  ['whitespace-only base64', { base64: '   ', mimetype: 'image/jpeg' }, /Album photo 2 base64 cannot be blank/],
  ['whitespace-only base64 with data URI prefix', { base64: 'data:image/jpeg;base64,   ', mimetype: 'image/jpeg' }, /Album photo 2 base64 cannot be blank/],
  ['whitespace-only base64 alongside url', { ...photoA, base64: '   ' }, /Album photo 2 base64 cannot be blank/],
  ['non-http url', { url: 'file:///etc/passwd' }, /Album photo 2 url must be a valid http:\/\/ or https:\/\/ URL/],
  ['malformed url', { url: 'https://' }, /Album photo 2 url must be a valid http:\/\/ or https:\/\/ URL/],
  ['non-string url', { url: 123 }, /Album photo 2 url must be a string/],
  ['base64 without mimetype', { base64: 'AAAA' }, /Album photo 2 mimetype is required when using base64/],
  ['base64 with null mimetype', { base64: 'AAAA', mimetype: null }, /Album photo 2 mimetype is required when using base64/],
  ['base64 with blank mimetype', { base64: 'AAAA', mimetype: '   ' }, /Album photo 2 mimetype is required when using base64/],
  ['base64 with leading-space mimetype', { base64: 'AAAA', mimetype: ' image/png ' }, /Album photo 2 mimetype must be an image\//],
  ['base64 with application/octet-stream mimetype', { base64: 'AAAA', mimetype: 'application/octet-stream' }, /Album photo 2 mimetype must be an image\//],
  ['base64 with non-image mimetype', { base64: 'AAAA', mimetype: 'application/pdf' }, /Album photo 2 mimetype must be an image\//],
  ['url with leading-space mimetype', { ...photoA, mimetype: ' image/png ' }, /Album photo 2 mimetype must be an image\//],
  ['url with non-image mimetype', { ...photoA, mimetype: 'video/mp4' }, /Album photo 2 mimetype must be an image\//],
  ['over-long filename', { ...photoA, filename: 'a'.repeat(256) }, /Album photo 2 filename cannot exceed 255 characters/],
  ['over-long caption', { ...photoA, caption: 'a'.repeat(1025) }, /Album photo 2 caption cannot exceed 1024 characters/],
  ['non-string caption', { ...photoA, caption: { text: 'hi' } }, /Album photo 2 caption must be a string/],
  ['boolean caption', { ...photoA, caption: true }, /Album photo 2 caption must be a string/],
  ['NaN caption', { ...photoA, caption: Number.NaN }, /Album photo 2 caption must be a string/],
  ['Infinity filename', { ...photoA, filename: Number.POSITIVE_INFINITY }, /Album photo 2 filename must be a string/],
  ['Date object with url property', Object.assign(new Date(), photoA), /Album photo 2 must be a JSON object/],
  ['prototype-only url not serialized by JSON', Object.create(photoA), /Album photo 2 must provide either url or base64/],
  ['unsupported quotedMessageId field', { ...photoA, quotedMessageId: 'Q1' }, /Album photo 2 has unsupported field "quotedMessageId"/],
  ['unsupported mentions field', { ...photoA, mentions: ['628111@c.us'] }, /Album photo 2 has unsupported field "mentions"/],
]) {
  test(`rejects an item with ${label}`, () => {
    assert.throws(() => parseAlbumItems([photoA, item]), pattern);
  });
}

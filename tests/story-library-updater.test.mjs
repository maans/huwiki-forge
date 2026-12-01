import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {examples, fetchCatalog, normalizeGame, validateCatalog} from '../scripts/update-story-library.mjs';

const now = new Date('2026-12-01T10:15:00Z');
const game = (tuid, title = 'Story ' + tuid, extra = {}) => ({
  tuid, title, author: 'A. Writer', devsys: 'Twine', published: {machine: '2025-03-04'}, ...extra
});

function pageSequence(pages) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({url: new URL(url), options});
    assert.ok(calls.length <= pages.length, 'updater requested an unexpected extra page');
    const page = pages[calls.length - 1];
    if (page instanceof Error) throw page;
    return {ok: true, status: 200, json: async () => ({games: page})};
  };
  return {fetcher, calls};
}

async function snapshot(t) {
  t.mock.method(console, 'log', () => {});
  const {fetcher} = pageSequence([[game('abcdefghijklmno')], []]);
  return fetchCatalog(fetcher, {delay: 0, now});
}

test('updater continues beyond short pages, deduplicates IDs and stops only at the empty page', async t => {
  t.mock.method(console, 'log', () => {});
  const a = game('abcdefghijklmno', 'First version', {
    averageRating: 4.25, numRatings: 12, description: '<script>untrusted()</script>',
    coverArtLink: 'https://example.org/cover.png', link: 'javascript:untrusted()'
  });
  const {fetcher, calls} = pageSequence([[a], [game(a.tuid, 'A duplicate'), game('otherstory')], []]);
  const result = await fetchCatalog(fetcher, {delay: 0, now});
  assert.equal(result.count, 2);
  assert.equal(result.pages, 3);
  assert.equal(result.updated, '2026-12-01');
  assert.deepEqual(result.entries.slice(0, examples.length), examples);
  const imported = result.entries.filter(entry => entry.source === 'ifdb');
  assert.deepEqual(imported.map(entry => entry.id), ['ifdb:abcdefghijklmno', 'ifdb:otherstory']);
  assert.equal(imported[0].title, 'First version');
  assert.equal(imported[0].url, 'https://ifdb.org/viewgame?id=abcdefghijklmno');
  assert.equal(imported[0].rating, 4.25);
  assert.equal(imported[0].ratingCount, 12);
  assert.equal('description' in imported[0], false);
  assert.equal('coverArtLink' in imported[0], false);
  assert.deepEqual(calls.map(call => call.url.searchParams.get('pg')), ['1', '2', '3']);
  for (const {url, options} of calls) {
    assert.equal(url.origin, 'https://ifdb.org');
    assert.equal(url.searchParams.get('searchfor'), 'system:Twine');
    assert.equal(url.searchParams.get('sortby'), 'ttl');
    assert.equal(url.searchParams.has('json'), true);
    assert.equal(url.searchParams.has('game'), true);
    assert.equal(options.headers.Accept, 'application/json');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('valid legacy 15-character IFDB IDs are accepted; missing or non-text IDs are rejected', () => {
  assert.equal(normalizeGame(game('abcdefghijklmno')).id, 'ifdb:abcdefghijklmno');
  for (const tuid of [undefined, null, 123, true, {}, '', 'abc/def', 'abc?x=1', 'a'.repeat(65)]) {
    assert.throws(() => normalizeGame(game(tuid)), /Invalid IFDB game entry/, String(tuid));
  }
  for (const title of ['', ' \t\n', null, 14]) {
    assert.throws(() => normalizeGame(game('goodid', title)), /Invalid IFDB game entry/);
  }
});

test('a repeated remote page aborts instead of publishing a silently truncated catalog', async t => {
  t.mock.method(console, 'log', () => {});
  const {fetcher, calls} = pageSequence([[game('first')], [game('first')]]);
  await assert.rejects(fetchCatalog(fetcher, {delay: 0, now}), /repeated a page/);
  assert.equal(calls.length, 2);
});

test('page limit aborts an unfinished catalog even when every page has a new ID', async t => {
  t.mock.method(console, 'log', () => {});
  const {fetcher, calls} = pageSequence([[game('first')], [game('second')]]);
  await assert.rejects(fetchCatalog(fetcher, {delay: 0, maxPages: 2, now}), /page limit/);
  assert.equal(calls.length, 2);
});

test('network, HTTP and JSON failures reject the complete refresh', async t => {
  t.mock.method(console, 'log', () => {});
  const {fetcher, calls} = pageSequence([[game('first')], new Error('network is unavailable')]);
  await assert.rejects(fetchCatalog(fetcher, {delay: 0, now}), /network is unavailable/);
  assert.equal(calls.length, 2);

  let parsed = false;
  await assert.rejects(fetchCatalog(async () => ({
    ok: false, status: 503, json: async () => {parsed = true; return {games: []};}
  }), {delay: 0, now}), /HTTP 503/);
  assert.equal(parsed, false, 'a failed HTTP response is never treated as a successful empty page');

  await assert.rejects(fetchCatalog(async () => ({
    ok: true, status: 200, json: async () => {throw new SyntaxError('invalid JSON');}
  }), {delay: 0, now}), /invalid JSON/);
});

test('malformed payloads and an empty catalog abort instead of replacing useful data', async t => {
  t.mock.method(console, 'log', () => {});
  for (const payload of [null, {}, {games: {}}, {games: null}, {error: 'service unavailable'}]) {
    await assert.rejects(fetchCatalog(async () => ({ok: true, json: async () => payload}), {
      delay: 0, now
    }), /games array/);
  }
  const malformed = pageSequence([[game('first')], [{tuid: 'bad', title: ''}]]);
  await assert.rejects(fetchCatalog(malformed.fetcher, {delay: 0, now}), /Invalid IFDB game entry/);
  const empty = pageSequence([[]]);
  await assert.rejects(fetchCatalog(empty.fetcher, {delay: 0, now}), /catalogue count/);
});

test('snapshot checksum covers the normalized IFDB entries and detects changed content', async t => {
  const result = await snapshot(t);
  const rows = result.entries.filter(entry => entry.source === 'ifdb');
  assert.equal(result.sha256, createHash('sha256').update(JSON.stringify(rows)).digest('hex'));
  assert.equal(validateCatalog(structuredClone(result)).count, 1);

  const tampered = structuredClone(result);
  tampered.entries.at(-1).title = 'A changed title';
  assert.throws(() => validateCatalog(tampered), /checksum/);
  const badHash = {...result, sha256: '0'.repeat(64)};
  assert.throws(() => validateCatalog(badHash), /checksum/);
});

test('snapshot validation rejects wrong counts, duplicate IDs, unsafe links and stale examples', async t => {
  const result = await snapshot(t);
  assert.throws(() => validateCatalog({...result, count: 2}), /count/);
  assert.throws(() => validateCatalog({...result, schema: 'unknown'}), /Invalid story library snapshot/);
  const duplicate = structuredClone(result);
  duplicate.entries.push(structuredClone(duplicate.entries.at(-1)));
  assert.throws(() => validateCatalog(duplicate), /duplicate/);
  const unsafe = structuredClone(result);
  unsafe.entries.at(-1).url = 'javascript:untrusted()';
  assert.throws(() => validateCatalog(unsafe), /Invalid or duplicate/);
  const stale = structuredClone(result);
  stale.entries[0].author = 'Incorrect author';
  assert.throws(() => validateCatalog(stale), /bundled import examples are stale/);
});

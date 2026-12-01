import test from 'node:test';
import assert from 'node:assert/strict';
import { ageInDays, postedDateFromReport, postedDateInLine, postedDatesByUrl, reportPostingUrl } from '../src/lib/posted-dates.mjs';

test('a Posted line is read in every format reports use', () => {
  assert.equal(postedDateFromReport('Posted: 2026-05-04 (Ashby `publishedAt` 2026-05-04T19:04:38Z)'), '2026-05-04');
  assert.equal(postedDateFromReport('Posted: Nov 10, 2026'), '2026-11-10');
  assert.equal(postedDateFromReport('Posted: November 20, 2026 (ATS release date)'), '2026-11-20');
  assert.equal(postedDateFromReport('Posted: 16-Nov-2026'), '2026-11-16');
  assert.equal(postedDateFromReport('**Posted:** 2026-08-04 (Requisition ID 457527)'), '2026-08-04');
});

test('the freshness row is the fallback when the Posted line has no date', () => {
  const report = [
    '| Posting freshness | "Posted since 24-Nov-2026", 7 days before this evaluation | Positive |',
    'Posted: not visible in source',
  ].join('\n');
  assert.equal(postedDateFromReport(report), '2026-11-24');
  assert.equal(postedDateInLine('| Posting freshness | `datePosted` 2026-12-01 in the page metadata |'), '2026-12-01');
  assert.equal(postedDateInLine('| Posting freshness | Page shows "Posting Date: Nov 10, 2026" (21 days old) |'), '2026-11-10');
});

test('a first-seen day is not read as the publication day', () => {
  const line = '| Posting freshness | No posted date on the page. Local scan history first saw this URL on 2026-11-30 |';
  assert.equal(postedDateFromReport(line), '');
  assert.equal(postedDateFromReport('Posted: not visible in source'), '');
});

test('scan history is indexed by header name', () => {
  const tsv = 'url\tfirst_seen\tportal\tposted_at\nhttps://a/1\t2026-12-01\tx\t2026-05-04\nhttps://a/2\t2026-12-01\tx\t\n';
  const index = postedDatesByUrl(tsv);
  assert.equal(index.get('https://a/1'), '2026-05-04');
  assert.equal(index.has('https://a/2'), false);
  assert.equal(postedDatesByUrl('url\tfirst_seen\nhttps://a/1\t2026-12-01\n').size, 0);
});

test('report URL header and age', () => {
  assert.equal(reportPostingUrl('**Score:** 3.6/5\n**URL:** https://jobs.example.com/1\n'), 'https://jobs.example.com/1');
  assert.equal(reportPostingUrl('**URL:** [ashby](https://jobs.example.com/2)'), 'https://jobs.example.com/2');
  assert.equal(ageInDays('2026-05-04', new Date(2026, 11, 1)), 211);
  assert.equal(ageInDays(undefined, new Date()), null);
});

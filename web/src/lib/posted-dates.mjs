/**
 * When was a tracked posting published? Pure helpers, no I/O.
 *
 * The tracker's Date column is the evaluation day. The publication day lives in
 * two other places: the `posted_at` column of data/scan-history.tsv (keyed by
 * posting URL) and the report itself (a `Posted:` line in the archived JD, or
 * the "Posting freshness" row of Block G). The pipeline list joins them so the
 * table can show how old a posting is.
 *
 * Plain .mjs with no npm deps, so `node:test` imports it without a TS runner.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// 2026-11-27 | 16-Nov-2026 | Nov 10, 2026 / November 20, 2026
const DATE = /(\d{4})-(\d{2})-(\d{2})|\b(\d{1,2})-([A-Za-z]{3})-(\d{4})\b|\b([A-Za-z]{3,9})\.? (\d{1,2}), (\d{4})\b/;
const KEYWORD = /posting date|date\s?posted|posted|published/gi;
/** How far after the keyword a date may start and still be read as that
 *  keyword's date. Keeps "No posted date on the page. First seen 2026-11-30"
 *  from reading the first-seen day as the publication day. */
const MAX_GAP = 25;

const pad = (n) => String(n).padStart(2, '0');

/** A calendar day (YYYY-MM-DD) from a regex match of DATE, or '' when the
 *  month name is not a month. */
function dayFromMatch(m) {
  if (m[1]) return `${m[1]}-${m[2]}-${m[3]}`;
  const [day, name, year] = m[4] ? [m[4], m[5], m[6]] : [m[8], m[7], m[9]];
  const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  return month < 0 ? '' : `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** The publication day a single line states, or ''. */
export function postedDateInLine(line) {
  KEYWORD.lastIndex = 0;
  for (let k = KEYWORD.exec(line); k; k = KEYWORD.exec(line)) {
    const rest = line.slice(k.index + k[0].length);
    const m = DATE.exec(rest);
    if (m && m.index <= MAX_GAP) {
      const day = dayFromMatch(m);
      if (day) return day;
    }
  }
  return '';
}

/**
 * The publication day a report states, or ''. A `Posted:` line wins over the
 * "Posting freshness" row, because the line is copied from the source and the
 * row is prose about it.
 * @param {string} text
 */
export function postedDateFromReport(text) {
  const lines = String(text ?? '').split('\n');
  const posted = lines.filter((l) => /^\**Posted\b/i.test(l.trim()));
  const freshness = lines.filter((l) => /posting freshness/i.test(l));
  for (const line of [...posted, ...freshness]) {
    const day = postedDateInLine(line);
    if (day) return day;
  }
  return '';
}

/** The posting URL from a report's `**URL:**` header line, or ''. */
export function reportPostingUrl(text) {
  const m = /^\*\*URL:\*\*\s*(\S+)/m.exec(String(text ?? ''));
  if (!m) return '';
  const link = /\((https?:\/\/[^)\s]+)\)/.exec(m[1]);
  return link ? link[1] : /^https?:\/\//.test(m[1]) ? m[1] : '';
}

/**
 * Index scan-history `posted_at` by posting URL. Columns are found by header
 * name; a history without a `posted_at` column gives an empty index.
 * @param {string} tsv
 * @returns {Map<string, string>}
 */
export function postedDatesByUrl(tsv) {
  const index = new Map();
  const lines = String(tsv ?? '').split('\n');
  const header = (lines[0] ?? '').replace(/\r$/, '').split('\t');
  const urlAt = header.indexOf('url');
  const postedAt = header.indexOf('posted_at');
  if (urlAt < 0 || postedAt < 0) return index;
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].replace(/\r$/, '').split('\t');
    const url = cells[urlAt];
    const day = (cells[postedAt] ?? '').trim().slice(0, 10);
    if (url && ISO_DAY.test(day)) index.set(url, day);
  }
  return index;
}

/** Whole days from `day` (YYYY-MM-DD) to `today` (a Date), or null. */
export function ageInDays(day, today) {
  if (!ISO_DAY.test(String(day ?? ''))) return null;
  const [y, m, d] = day.split('-').map(Number);
  const then = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((now - then) / 86_400_000);
}

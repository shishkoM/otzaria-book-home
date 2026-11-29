/* Local, offline worker. The owner terminates this worker on timeout/cancel.
 * No regular expression supplied by a user executes on the UI thread. */
'use strict';

let matcher = null;

function advanceStringIndex(text, index) {
  const point = text.codePointAt(index);
  return index + (point !== undefined && point > 0xffff ? 2 : 1);
}

function scanText(text, limit) {
  matcher.lastIndex = 0;
  const matches = [];
  let lineIndex = 0;
  let countedUntil = 0;
  let lineStart = 0;
  let cachedLineStart = -1;
  let lineEnd = 0;
  let match;
  while ((match = matcher.exec(text))) {
    if (matches.length >= limit) return { matches, truncated: true };
    // Match offsets increase; each source character is counted at most once.
    while (countedUntil < match.index) {
      if (text.charCodeAt(countedUntil) === 10) { lineIndex += 1; lineStart = countedUntil + 1; }
      countedUntil += 1;
    }
    if (cachedLineStart !== lineStart) {
      const nextLine = text.indexOf('\n', lineStart);
      lineEnd = nextLine < 0 ? text.length : nextLine;
      cachedLineStart = lineStart;
    }
    const snippetStart = Math.max(lineStart, match.index - 120);
    matches.push({
      index: lineIndex,
      offset: match.index,
      text: text.slice(snippetStart, Math.min(lineEnd, snippetStart + 700)).trim(),
      match: match[0].slice(0, 120)
    });
    if (!match[0].length) matcher.lastIndex = advanceStringIndex(text, matcher.lastIndex);
  }
  return { matches, truncated: false };
}

self.onmessage = ({ data }) => {
  const { id, type } = data || {};
  try {
    let result;
    if (type === 'init') {
      matcher = new RegExp(String(data.pattern), `${data.caseSensitive ? '' : 'i'}gu`);
      result = true;
    } else if (!matcher) {
      throw new Error('Regex worker has not been initialized');
    } else if (type === 'scan') {
      result = scanText(String(data.text), Math.max(1, Math.min(500, Number(data.limit) || 1)));
    } else if (type === 'filter') {
      result = [];
      for (let index = 0; index < data.texts.length; index += 1) {
        matcher.lastIndex = 0;
        const match = matcher.exec(String(data.texts[index]));
        if (match) result.push({ index, match: match[0].slice(0, 120) });
      }
    } else throw new Error('Unknown Regex worker operation');
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};

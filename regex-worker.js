/* Local, offline worker. The owner terminates this worker on timeout/cancel.
 * No regular expression supplied by a user executes on the UI thread. */
'use strict';

function installRegexWorker(scope) {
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
    // Include the matching part of a later line, keeping the first line as
    // the reader anchor and the existing bound even for enormous matches.
    const matchEnd = match.index + match[0].length;
    const snippetEnd = Math.min(snippetStart + 700, Math.max(lineEnd, matchEnd));
    let endIndex = lineIndex;
    for (let i = match.index; i < matchEnd; i++) if (text.charCodeAt(i) === 10) endIndex++;
    matches.push({
      index: lineIndex,
      endIndex,
      offset: match.index,
      text: text.slice(snippetStart, snippetEnd).trim(),
      continuesToNextLine: matchEnd > lineEnd,
      match: match[0].slice(0, 120)
    });
    if (!match[0].length) matcher.lastIndex = advanceStringIndex(text, matcher.lastIndex);
  }
  return { matches, truncated: false };
}

scope.onmessage = ({ data }) => {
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
    scope.postMessage({ id, result });
  } catch (error) {
    scope.postMessage({ id, error: String(error?.message || error) });
  }
};

}

// Windows Otzaria loads the UI from an opaque file:// origin. A classic
// script can be loaded locally, but a separate file:// Worker cannot. Export
// only this trusted, self-contained program; user input travels in messages.
if (typeof document === 'undefined') installRegexWorker(self);
else globalThis.HomeRegexWorkerSource = `(${installRegexWorker.toString()})(self);`;

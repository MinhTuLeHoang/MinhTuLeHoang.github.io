// Pure zero-dependency fuzzy search engine for Command Palette
// Designed for intuitive ranking across top-1 AND runner-up results.

export function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWordStarts(text) {
  const starts = [];
  for (let i = 0; i < text.length; i += 1) {
    if (i === 0 || /[\s/\-&_.:]/.test(text[i - 1])) {
      starts.push(i);
    }
  }
  return starts;
}

function getAcronym(text) {
  return text
    .split(/[\s/\-&_.:]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('');
}

function isWordChar(ch) {
  return /[a-z0-9]/.test(ch);
}

// Damerau-Levenshtein distance with early exit threshold for typo tolerance
function damerauLevenshtein(a, b, maxDist) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    let rowMin = Infinity;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[m][n];
}

// Ordered subsequence match with gap and boundary scoring
function scoreSubsequence(text, token) {
  if (token.length === 0 || token.length > text.length) return -1;

  const wordStarts = new Set(getWordStarts(text));
  const indices = [];
  let tIdx = 0;

  for (let i = 0; i < text.length && tIdx < token.length; i += 1) {
    if (text[i] === token[tIdx]) {
      indices.push(i);
      tIdx += 1;
    }
  }

  if (tIdx !== token.length) return -1;

  let score = 260;
  let totalGap = 0;
  let boundaryHits = 0;
  let consecutiveRuns = 0;

  for (let k = 0; k < indices.length; k += 1) {
    const pos = indices[k];
    if (wordStarts.has(pos)) {
      boundaryHits += 1;
      score += 26;
    }
    if (k === 0) {
      if (pos === 0) score += 20;
      else score -= Math.min(pos * 1.5, 24);
    } else {
      const gap = pos - indices[k - 1] - 1;
      if (gap === 0) {
        consecutiveRuns += 1;
        score += 22;
      } else {
        totalGap += gap;
        score -= gap * 3.2;
      }
    }
  }

  // Reject weak scattered matches on longer non-boundary hits
  const span = indices[indices.length - 1] - indices[0] + 1;
  const maxAllowedGap = Math.max(4, token.length * 2.5);
  if (totalGap > maxAllowedGap && boundaryHits < 2 && consecutiveRuns < token.length - 1) {
    return -1;
  }
  if (token.length >= 4 && span > token.length * 3.2 && boundaryHits < 2) {
    return -1;
  }

  score -= Math.min(text.length * 0.4, 24);
  return score;
}

// Score a single query token against a single normalized target string
export function scoreToken(rawText, rawToken) {
  const text = normalizeText(rawText);
  const token = normalizeText(rawToken);
  if (!token) return 0;
  if (!text) return -1;

  // 1. Exact full match
  if (text === token) return 1000;

  // 2. Prefix match
  if (text.startsWith(token)) {
    return 860 - Math.min(text.length - token.length, 60) * 0.5;
  }

  const words = text.split(/[\s/\-&_.:]+/).filter(Boolean);

  // 3. Exact word match
  const exactWordIdx = words.indexOf(token);
  if (exactWordIdx !== -1) {
    return 810 - exactWordIdx * 12 - Math.min(text.length * 0.25, 20);
  }

  // 4. Word-prefix match
  const wordPrefixIdx = words.findIndex((w) => w.startsWith(token));
  if (wordPrefixIdx !== -1) {
    return 740 - wordPrefixIdx * 14 - Math.min(words[wordPrefixIdx].length - token.length, 30) * 0.4;
  }

  // 5. Exact acronym / initials match (e.g. "am" -> "About Me", "ee" -> "Experience & Education")
  if (token.length >= 2) {
    const acronym = getAcronym(text);
    if (acronym === token) return 660;
  }

  // 6. Substring match
  const subIdx = text.indexOf(token);
  if (subIdx !== -1) {
    return 620 - Math.min(subIdx * 2, 40) - Math.min(text.length - token.length, 50) * 0.3;
  }

  // Punctuation-only tokens (e.g. ">", "???") must match literally
  if (![...token].some(isWordChar)) {
    return -1;
  }

  // 7. Prefix acronym match
  if (token.length >= 2) {
    const acronym = getAcronym(text);
    if (acronym.startsWith(token)) return 500 - (acronym.length - token.length) * 6;
  }

  // 8. Ordered subsequence fuzzy match (e.g. "aou" -> "About Me")
  const subSeqScore = scoreSubsequence(text, token);

  // 9. Typo tolerance (Damerau-Levenshtein) against individual words
  let typoScore = -1;
  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;
    let bestWordIdx = -1;

    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      if (w.length < 3) continue;
      const dist = damerauLevenshtein(w, token, maxDist);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        bestWordIdx = i;
      }
      // Also allow prefix-length typo check (e.g. "abotu" vs "about")
      if (w.length > token.length + 1) {
        const prefixDist = damerauLevenshtein(w.slice(0, token.length), token, 1);
        if (prefixDist <= 1 && prefixDist < bestDist) {
          bestDist = prefixDist;
          bestWordIdx = i;
        }
      }
    }

    if (bestDist <= maxDist) {
      typoScore = 410 - bestDist * 75 - bestWordIdx * 10 - Math.min(text.length * 0.25, 20);
    }
  }

  return Math.max(subSeqScore, typoScore);
}

/**
 * Filter and rank items using fuzzy search.
 * Each item should provide `{ label, meta?, keywords? }` (any extra properties are preserved).
 *
 * @param {Array<{label: string, meta?: string, keywords?: string | string[]}>} items
 * @param {string} rawQuery
 * @returns {Array<{item: any, score: number, index: number}>}
 */
export function fuzzySearch(items, rawQuery) {
  const query = normalizeText(rawQuery);
  if (!query) {
    return items.map((item, index) => ({ item, score: 0, index }));
  }

  const tokens = query.split(' ').filter(Boolean);
  const results = [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const label = item.label || '';
    const meta = item.meta || '';
    const keywords = Array.isArray(item.keywords) ? item.keywords.join(' ') : item.keywords || '';
    const combined = `${label} ${meta} ${keywords}`.trim();

    let totalScore = 0;
    let allMatched = true;

    for (const token of tokens) {
      const labelScore = scoreToken(label, token);
      const metaScore = meta ? scoreToken(meta, token) * 0.62 : -1;
      const kwScore = keywords ? scoreToken(keywords, token) * 0.58 : -1;
      const best = Math.max(labelScore, metaScore, kwScore);

      if (best <= 0) {
        allMatched = false;
        break;
      }
      totalScore += best;
    }

    if (!allMatched) continue;

    // Bonus for full multi-word phrase matching directly in label or combined string
    if (tokens.length > 1) {
      const fullLabelScore = scoreToken(label, query);
      if (fullLabelScore > 0) totalScore += fullLabelScore * 0.35;
      else if (normalizeText(combined).includes(query)) totalScore += 180;
    }

    results.push({ item, score: totalScore, index });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });

  return results;
}

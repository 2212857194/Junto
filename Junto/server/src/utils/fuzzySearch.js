// server/src/utils/fuzzySearch.js
export class FuzzySearch {
  // Check if `pattern` chars appear in `text` in order (non-consecutive allowed)
  static isSubsequence(pattern, text) {
    if (!pattern || !text) return false;
    let pi = 0;
    const p = pattern.toLowerCase();
    const t = text.toLowerCase();
    for (let i = 0; i < t.length && pi < p.length; i++) {
      if (t[i] === p[pi]) pi++;
    }
    return pi === p.length;
  }

  static search(query, items, keys = ["name", "title", "description"]) {
    if (!query || !items || items.length === 0) return [];

    const normalizedQuery = query.toLowerCase().trim();

    return items.filter((item) => {
      return keys.some((key) => {
        const value = item[key];
        if (!value) return false;

        const normalizedValue = value.toLowerCase();

        // 1. Direct contain
        if (normalizedValue.includes(normalizedQuery)) {
          return true;
        }

        // 2. Word-level matching (all words present)
        const queryWords = normalizedQuery.split(/\s+/);
        const valueWords = normalizedValue.split(/\s+/);

        if (
          queryWords.every((qWord) =>
            valueWords.some((vWord) => vWord.includes(qWord)),
          )
        ) {
          return true;
        }

        // 3. Subsequence (non-consecutive) match e.g., "jj" matches "job join" if letters appear in order
        if (this.isSubsequence(normalizedQuery, normalizedValue)) {
          return true;
        }

        return false;
      });
    });
  }

  static getMatchScore(query, text) {
    if (!text) return 0;

    const normalizedQuery = query.toLowerCase();
    const normalizedText = text.toLowerCase();

    let score = 0;

    // Exact match (highest)
    if (normalizedText === normalizedQuery) score += 1000;

    // Starts with (high)
    if (normalizedText.startsWith(normalizedQuery)) score += 500;

    // Contains consecutively
    if (normalizedText.includes(normalizedQuery)) score += 300;

    // Subsequence (non-consecutive but in order)
    if (this.isSubsequence(normalizedQuery, normalizedText)) score += 150;

    // Word-level matches
    const queryWords = normalizedQuery.split(/\s+/);
    const textWords = normalizedText.split(/\s+/);

    queryWords.forEach((qWord) => {
      if (textWords.some((tWord) => tWord === qWord)) score += 50;
      else if (textWords.some((tWord) => tWord.includes(qWord))) score += 20;
    });

    // Small boost for shorter strings matching
    if (normalizedText.length < 30 && normalizedText.includes(normalizedQuery))
      score += 10;

    // Typo tolerance using Levenshtein distance: small distances relative to length get a boost
    const lev = this.levenshteinDistance(normalizedQuery, normalizedText);
    const maxLen = Math.max(normalizedQuery.length, normalizedText.length, 1);
    const rel = lev / maxLen;
    // if relative distance is small (<0.3) consider it a fuzzy match and add score
    if (rel > 0 && rel < 0.3) {
      // closer => larger boost
      score += Math.round((1 - rel) * 200);
    }

    return score;
  }

  // Standard Levenshtein distance
  static levenshteinDistance(a = "", b = "") {
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;

    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost,
        );
      }
    }
    return dp[m][n];
  }
}

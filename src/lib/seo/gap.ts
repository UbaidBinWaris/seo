/**
 * Keyword gap without a paid ranking database: a competitor keyword is "covered" when one of your
 * pages or Search Console queries already contains most of its meaningful words.
 */

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "for", "to", "in", "on", "at", "by", "with", "from", "into", "is", "are", "be",
  "your", "you", "my", "our", "how", "what", "why", "when", "where", "which", "who", "best", "top", "near", "me", "vs",
  "do", "does", "can", "i", "it", "this", "that", "get", "online",
]);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Meaningful, lightly stemmed words: "Best Wedding Cakes in Lahore" -> ["wedding", "cake", "lahore"]. */
export function keywordTokens(text: string): string[] {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/);
  return [...new Set(words.filter((w) => w.length > 1 && !STOPWORDS.has(w)).map(stem))];
}

/** Share of the keyword's words (0-1) found together in the best-matching phrase. */
function bestCoverage(tokens: readonly string[], index: Map<string, number[]>): number {
  const matches = new Map<number, number>();
  for (const token of tokens) {
    for (const phrase of index.get(token) ?? []) matches.set(phrase, (matches.get(phrase) ?? 0) + 1);
  }
  const best = Math.max(0, ...matches.values());
  return best / tokens.length;
}

/**
 * Competitor keywords that none of `yourPhrases` (your page titles, queries you rank for, tracked
 * keywords) covers. 0.75 means a 4-word keyword needs 3 of its words in one phrase.
 */
export function findKeywordGaps<T extends { keyword: string }>(theirs: readonly T[], yourPhrases: readonly string[], threshold = 0.75): T[] {
  const index = new Map<string, number[]>();
  yourPhrases.forEach((phrase, i) => {
    for (const token of keywordTokens(phrase)) {
      const list = index.get(token);
      if (list) list.push(i);
      else index.set(token, [i]);
    }
  });
  return theirs.filter((row) => {
    const tokens = keywordTokens(row.keyword);
    return tokens.length > 0 && bestCoverage(tokens, index) < threshold;
  });
}

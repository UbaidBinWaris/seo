export type SearchIntent = "transactional" | "commercial" | "informational" | "navigational";

/**
 * Word lists for a free, instant intent guess. Rules beat nothing, but they mostly know English (plus Roman Urdu/Hindi
 * question words and a few Spanish ones): other keywords usually come back null ("unknown") rather than guessed wrong.
 */
const NAVIGATIONAL = ["login", "log in", "sign in", "signin", "sign up", "my account", "customer service", "contact", "phone number", "official site", "official website"];
const COMMERCIAL = ["best", "top", "vs", "versus", "review", "reviews", "compare", "comparison", "alternative", "alternatives", "recommended", "top rated", "pros and cons"];
const TRANSACTIONAL = [
  "buy", "order", "price", "prices", "pricing", "cost", "costs", "cheap", "cheapest", "affordable", "discount", "coupon",
  "deal", "deals", "for sale", "sale", "delivery", "hire", "book", "booking", "quote", "rent", "rental", "shop", "store",
  "subscribe", "subscription", "download", "free trial", "near me", "online", "services", "service", "company", "companies",
  "agency", "supplier", "suppliers", "wholesale", "installation", "repair", "template", "templates", "theme", "themes",
  "promo code", "qeemat", "keemat",
];
/** Product-type words: someone comparing tools. Weaker than buying words, so "generator price" stays transactional. */
const TOOL = ["builder", "builders", "maker", "generator", "software", "platform", "platforms", "tool", "tools", "app", "apps", "plugin", "plugins"];
const INFORMATIONAL = [
  "guide", "tutorial", "tips", "ideas", "meaning", "definition", "examples", "example", "history", "benefits", "types", "learn",
  "diy", "recipe", "recipes", "checklist", "explained", "design", "designs", "pics", "pictures", "photos", "images", "inspiration",
  "step by step", "quotes", "wishes", "facts",
];

/** First words that make a search a question (English, then Spanish). */
const QUESTION_STARTS = new Set([
  "how", "what", "why", "when", "who", "which", "is", "are", "can", "could", "does", "do", "did", "should", "will", "would",
  "como", "cómo", "que", "qué", "cual", "cuál",
]);
/** Roman Urdu/Hindi question words. They usually come last ("website kaise banaye"), so they're matched anywhere. */
const QUESTION_WORDS = ["kya", "kaise", "kaisay", "kese", "kyun", "kyon", "kyu", "kahan", "kaun", "matlab"];
const WHERE_TO_BUY = /^where (to|can i|do i) (buy|order|get|find)\b/;

/** "Best Cakes, in Lahore!" -> " best cakes in lahore " (padded so phrase checks match whole words). */
function normalize(text: string): string {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
  return ` ${words.join(" ")} `;
}

function hasAny(padded: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => padded.includes(` ${phrase} `));
}

/** Best guess at what the searcher wants. null = no clear signal. `brands` are names that make a search navigational. */
export function classifyIntent(keyword: string, brands: readonly string[] = []): SearchIntent | null {
  const padded = normalize(keyword);
  const bare = padded.trim();
  if (!bare) return null;

  if (WHERE_TO_BUY.test(bare)) return "transactional";
  if (QUESTION_STARTS.has(bare.split(" ")[0] ?? "") || hasAny(padded, QUESTION_WORDS)) return "informational";
  if (hasAny(padded, NAVIGATIONAL)) return "navigational";
  if (hasAny(padded, COMMERCIAL)) return "commercial";
  if (hasAny(padded, TRANSACTIONAL)) return "transactional";
  if (hasAny(padded, INFORMATIONAL)) return "informational";
  if (hasAny(padded, TOOL)) return "commercial";
  const brandNames = brands.map((b) => normalize(b).trim()).filter((b) => b.length >= 3);
  if (hasAny(padded, brandNames)) return "navigational";
  return null;
}

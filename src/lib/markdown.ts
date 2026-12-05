import { Marked, type Tokens } from "marked";

/**
 * Markdown → HTML for AI-written drafts.
 *
 * The draft is model output built from a fetched web page, so it's untrusted: a page could carry
 * prompt-injected `<script>` tags or `javascript:` links. Raw HTML is escaped (shown as text) and
 * only http(s), mailto and relative links survive.
 */

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ESCAPES[ch] ?? ch);
}

export function isSafeHref(href: string): boolean {
  const value = href.trim();
  if (value.startsWith("/") || value.startsWith("#")) return !value.startsWith("//");
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

const markdown = new Marked({
  gfm: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return escapeHtml(text);
    },
    // Returning false falls back to marked's default renderer for safe URLs.
    link(token: Tokens.Link): string | false {
      return isSafeHref(token.href) ? false : this.parser.parseInline(token.tokens);
    },
    image(token: Tokens.Image): string | false {
      return isSafeHref(token.href) ? false : escapeHtml(token.text);
    },
  },
});

export function markdownToHtml(source: string): string {
  return markdown.parse(source, { async: false });
}

/** `[ADD: …]` markers the writer leaves where only the business owner knows the facts. */
export function findPlaceholders(source: string): string[] {
  return [...source.matchAll(/\[ADD:\s*([^\]]+)\]/g)].map((m) => (m[1] ?? "").trim());
}

export type DraftExports = {
  markdown: string;
  html: string;
  /** Same as html minus the H1, for showing inside a page that already has its own H1 */
  previewHtml: string;
};

/** Full page (H1 + body + FAQ) as Markdown and as HTML, ready to paste into a CMS. */
export function buildDraftExports(draft: {
  h1: string;
  body: string;
  faq: readonly { question: string; answer: string }[];
}): DraftExports {
  const faqMarkdown = draft.faq.length
    ? ["", "## FAQ", "", ...draft.faq.flatMap((item) => [`### ${item.question}`, "", item.answer, ""])].join("\n")
    : "";
  const withoutTitle = `${draft.body.trim()}\n${faqMarkdown}`.trim();
  const markdownText = `# ${draft.h1}\n\n${withoutTitle}`;
  return { markdown: markdownText, html: markdownToHtml(markdownText), previewHtml: markdownToHtml(withoutTitle) };
}

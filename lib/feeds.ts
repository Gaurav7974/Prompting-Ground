import rawSources from "../data/sources.json";

export type SourceKind = "markdown" | "html" | "atom" | "rss";
export type SourceSpec = {
  name: string;
  kind: SourceKind;
  url: string;
  track: "coding" | "everyday";
  category: string;
};

export const sourceRegistry = rawSources as SourceSpec[];

// Keep stable guide keys for daily editions, saved localStorage entries, and existing checks.
function urlFor(name: string, fallback: string) {
  return sourceRegistry.find(source => source.name === name)?.url ?? fallback;
}

export const guides = {
  OpenAI: urlFor("OpenAI Prompt Engineering", "https://developers.openai.com/api/docs/guides/prompt-engineering.md").replace(/\.md$/, ""),
  Claude: urlFor("Claude Prompting Best Practices", "https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices.md").replace(/\.md$/, ""),
  Gemini: urlFor("Gemini Prompting Strategies", "https://aistudio.google.com/docs/prompting-strategies.md").replace(/\.md$/, ""),
  Cursor: urlFor("Cursor Agent Best Practices", "https://cursor.com/blog/agent-best-practices"),
  Copilot: "https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering",
};

export type Source = keyof typeof guides;

function decodeEntities(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/[‐‑–—]/g, "-");
}

function stripTags(html: string) {
  return decodeEntities(
    decodeEntities(html)
      .replace(/<(script|style|svg|pre|nav|footer|header|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function markdownToSections(markdown: string) {
  return markdown
    .replace(/ \{#[^}]+\}/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .split(/^#{2,3} /m)
    .slice(1)
    .filter(section => section.length > 260 && !/^(table of contents|migration|medication|payments|next steps|other resources|choosing a model|documentation index|model-specific)/i.test(section.trim()))
    .map(section => section
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/^#+\s*/, "")
      .replace(/[ \t]+/g, " ")
      .replace(/[‐‑–]/g, "-")
      .trim());
}

function cursorArticle(html: string) {
  return html.split(/<script\b/i).filter(s => s.includes("<h2 ")).map(s => s.split("<footer")[0])
    .join(" ").replace(/<(pre|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([23])\b[^>]*>/gi, (_, n) => "\n" + "#".repeat(Number(n)) + " ")
    .replace(/<\/h[23]>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&")
    .replace(/ +/g, " ").replace(/^(###? )# ?/gm, "$1");
}

function htmlToSections(html: string) {
  const cleaned = html
    .replace(/<(script|style|svg|pre|nav|footer|header|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([23])\b[^>]*>/gi, (_, n) => "\n" + "#".repeat(Number(n)) + " ")
    .replace(/<\/h[23]>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return markdownToSections(decodeEntities(cleaned));
}

async function feedToSections(xml: string, tag: "entry" | "item", deadline: AbortSignal) {
  const re = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
  const items = xml.match(re) ?? [];
  const sections: string[] = [];
  let fetchedLinks = 0;
  for (const item of items.slice(0, 8)) {
    if (deadline.aborted) break;
    const title = stripTags(item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const body = item.match(/<(?:content:encoded|content|description|summary)[^>]*>([\s\S]*?)<\/(?:content:encoded|content|description|summary)>/i)?.[1] ?? "";
    const text = stripTags(body);
    if (text.length >= 220) {
      sections.push(`${title}\n${text}`);
      continue;
    }
    const href = (item.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? stripTags(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "")).trim();
    if (href.startsWith("https://") && fetchedLinks < 2) {
      fetchedLinks++;
      const res = await fetch(href, {
        signal: AbortSignal.any([deadline, AbortSignal.timeout(4000)]),
        headers: { "User-Agent": "PromptingGroundRadar/1.0" },
        redirect: "follow",
      }).catch(() => null);
      if (res?.ok) {
        const html = await res.text().catch(() => "");
        sections.push(...htmlToSections(html).slice(0, 2));
      }
    }
  }
  return sections;
}

export async function readGuide(source: keyof typeof guides, deadline: AbortSignal) {
  const url = source === "Cursor" ? guides.Cursor
    : source === "Copilot" ? "https://docs.github.com/api/article/body?pathname=" + new URL(guides.Copilot).pathname
    : guides[source] + ".md";
  const response = await fetch(url, {
    signal: AbortSignal.any([deadline, AbortSignal.timeout(4500)]), redirect: "error", cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return [];
  const body = await response.text().catch(() => "");
  const markdown = source === "Cursor" ? cursorArticle(body) : body.replace(/ \{#[^}]+\}/g, "");
  return markdownToSections(markdown).filter(section => section.length > 350);
}

export async function readSource(spec: SourceSpec, deadline: AbortSignal) {
  const response = await fetch(spec.url, {
    signal: AbortSignal.any([deadline, AbortSignal.timeout(5500)]),
    headers: { "User-Agent": "PromptingGroundRadar/1.0" },
    redirect: "follow",
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return [];
  const body = await response.text().catch(() => "");
  if (spec.kind === "html") return htmlToSections(body);
  if (spec.kind === "atom") return await feedToSections(body, "entry", deadline);
  if (spec.kind === "rss") return await feedToSections(body, "item", deadline);
  return markdownToSections(body);
}

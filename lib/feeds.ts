export const guides = {
  OpenAI: "https://developers.openai.com/api/docs/guides/prompt-engineering",
  Claude: "https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices",
  Gemini: "https://aistudio.google.com/docs/prompting-strategies",
  Cursor: "https://cursor.com/blog/agent-best-practices",
  Copilot: "https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering",
};

export type Source = keyof typeof guides;

function cursorArticle(html: string) {
  return html.split(/<script\b/i).filter(s => s.includes("<h2 ")).map(s => s.split("<footer")[0])
    .join(" ").replace(/<(pre|svg|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([23])\b[^>]*>/gi, (_, n) => "\n" + "#".repeat(Number(n)) + " ")
    .replace(/<\/h[23]>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&")
    .replace(/ +/g, " ").replace(/^(###? )# ?/gm, "$1");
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
  return markdown.replace(/```[\s\S]*?```/g, "").split(/^#{2,3} /m).slice(1)
    .filter(section => section.length > 350 && !/^(table of contents|model-specific|migration|medication|payments|next steps|other resources|choosing a model)/i.test(section))
    .map(section => section.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, "").replace(/[‐‑–]/g, "-"));
}

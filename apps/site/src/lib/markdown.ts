function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderInline(line: string): string {
  const escaped = escapeHtml(line);
  return escaped
    .replaceAll(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g,
      '<a href="$2" class="text-[var(--parvis-accent)] underline underline-offset-2">$1</a>',
    )
    .replaceAll(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replaceAll(/\*([^*]+)\*/g, "<em>$1</em>");
}

/**
 * Minimal, zero-dependency, XSS-safe Markdown renderer for parish pages.
 * All raw HTML is escaped before applying inline/block Markdown formatting.
 */
export function renderSafeMarkdown(markdown: string): string {
  const blocks = markdown.trim().split(/\n{2,}/);
  const htmlBlocks: Array<string> = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (trimmed === "") {
      continue;
    }

    if (trimmed.startsWith("### ")) {
      htmlBlocks.push(
        `<h3 class="mt-6 font-serif-display text-lg font-semibold text-[var(--parvis-ink)]">${renderInline(trimmed.slice(4))}</h3>`,
      );
      continue;
    }
    if (trimmed.startsWith("## ")) {
      htmlBlocks.push(
        `<h2 class="mt-8 font-serif-display text-2xl font-semibold text-[var(--parvis-ink)]">${renderInline(trimmed.slice(3))}</h2>`,
      );
      continue;
    }
    if (trimmed.startsWith("# ")) {
      htmlBlocks.push(
        `<h1 class="mt-4 font-serif-display text-3xl font-semibold text-[var(--parvis-ink)]">${renderInline(trimmed.slice(2))}</h1>`,
      );
      continue;
    }

    const lines = trimmed.split("\n");
    if (lines.every((line) => /^[-*]\s+/.test(line.trim()))) {
      const items = lines
        .map((line) => `<li>${renderInline(line.trim().replace(/^[-*]\s+/, ""))}</li>`)
        .join("");
      htmlBlocks.push(
        `<ul class="mt-4 list-disc space-y-1.5 pl-6 text-[var(--parvis-ink-muted)]">${items}</ul>`,
      );
      continue;
    }

    htmlBlocks.push(
      `<p class="mt-4 leading-relaxed text-[var(--parvis-ink-muted)]">${lines.map((line) => renderInline(line)).join("<br />")}</p>`,
    );
  }

  return htmlBlocks.join("\n");
}

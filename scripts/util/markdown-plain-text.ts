/**
 * Strips Markdown and inline HTML syntax down to clean plain text for the
 * Standard.site `textContent` field (used by Bluesky to compute reading time
 * and by Atmosphere indexers for search).
 */
export function markdownToPlainText(markdown: string): string {
  let text = markdown.replace(/\r\n/g, '\n');

  // Strip YAML frontmatter and HTML comments.
  text = text.replace(/^---\n[\s\S]*?\n---\n?/, '');
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  // Keep fenced code body text while removing fence delimiters and language tags.
  text = text.replace(/^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm, '$1');

  // Replace Markdown images/links with visible text and drop reference definitions.
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  text = text.replace(/^\s*\[[^\]]+\]:\s+\S+.*$/gm, '');

  // Strip inline code backticks and HTML tags while preserving inner text.
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, '');

  // Strip table divider rows, pipe separators, headings, quotes, rules, and lists.
  text = text.replace(
    /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm,
    ''
  );
  text = text.replace(/\|/g, ' ');
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s{0,3}>\s?/gm, '');
  text = text.replace(/^\s{0,3}(?:[-*_]\s*){3,}$/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');

  // Strip bold, italic, and strikethrough emphasis markers.
  text = text.replace(/(\*\*|__)(.*?)\1/g, '$2');
  text = text.replace(/~~(.*?)~~/g, '$1');
  text = text.replace(
    /(^|[^\w])([*_])([^\s*_][\s\S]*?[^\s*_]|[^\s*_])\2(?=$|[^\w])/g,
    '$1$3'
  );

  return text
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

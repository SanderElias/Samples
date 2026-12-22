import { createHash } from 'node:crypto';

export const STANDARD_SITE_ORIGIN = 'https://samples.selias.dev';
export const STANDARD_SITE_HANDLE = 'sanderelias.nl';
export const STANDARD_SITE_DID = 'did:plc:uq4oucupssclrfw4jxsxroab';
export const PUBLICATION_COLLECTION = 'site.standard.publication';
export const DOCUMENT_COLLECTION = 'site.standard.document';

const PUBLICATION_LAUNCH_ISO = '2025-12-19T00:00:00.000Z';
const TID_ALPHABET = '234567abcdefghijklmnopqrstuvwxyz';
export const TID_PATTERN = /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;

export interface StandardSiteArticle {
  id: string;
  name: string;
  title: string;
  description?: string;
  tags?: string[];
  published?: boolean;
  dateAdded?: string;
  datePublished?: string;
}

export interface AtProtoBlobRef {
  $type: 'blob';
  ref: { $link: string };
  mimeType: string;
  size: number;
}

export interface PublicationRecord {
  $type: 'site.standard.publication';
  url: string;
  name: string;
  description: string;
  icon?: AtProtoBlobRef;
  basicTheme: {
    $type: 'site.standard.theme.basic';
    background: { $type: 'site.standard.theme.color#rgb'; r: number; g: number; b: number };
    foreground: { $type: 'site.standard.theme.color#rgb'; r: number; g: number; b: number };
    accent: { $type: 'site.standard.theme.color#rgb'; r: number; g: number; b: number };
    accentForeground: { $type: 'site.standard.theme.color#rgb'; r: number; g: number; b: number };
  };
  preferences: {
    showInDiscover: boolean;
  };
}

export interface DocumentRecord {
  $type: 'site.standard.document';
  site: string;
  path: string;
  title: string;
  publishedAt: string;
  description?: string;
  tags?: string[];
  coverImage?: AtProtoBlobRef;
  textContent?: string;
}

/**
 * Generates a deterministic, spec-compliant 13-character ATProto TID from a
 * stable seed and ISO timestamp so build-time HTML `<link>` tags and PDS sync
 * runs always agree on the exact same AT-URI without storing mutable state.
 */
export function generateDeterministicTid(seed: string, isoTimestamp: string): string {
  const parsedMs = Date.parse(isoTimestamp);
  const baseMs = Number.isFinite(parsedMs) && parsedMs > 0
    ? parsedMs
    : Date.parse(PUBLICATION_LAUNCH_ISO);

  const hash = createHash('sha256').update(seed, 'utf8').digest();
  const clockId = BigInt(((hash[0] << 8) | hash[1]) & 0x3ff);
  const subMs = BigInt(((hash[2] << 8) | hash[3]) % 1000);
  const timestampUs = BigInt(baseMs) * 1000n + subMs;

  // Mask bit 63 to 0 per the ATProto TID specification.
  const tidInt = ((timestampUs << 10n) | clockId) & ((1n << 63n) - 1n);

  let chars = '';
  for (let shift = 60n; shift >= 0n; shift -= 5n) {
    const index = Number((tidInt >> shift) & 31n);
    chars += TID_ALPHABET[index];
  }

  if (!TID_PATTERN.test(chars)) {
    throw new Error(`Generated invalid ATProto TID: ${chars}`);
  }
  return chars;
}

export const PUBLICATION_RKEY = generateDeterministicTid(
  `${PUBLICATION_COLLECTION}:${STANDARD_SITE_ORIGIN}`,
  PUBLICATION_LAUNCH_ISO
);

export const PUBLICATION_AT_URI = `at://${STANDARD_SITE_DID}/${PUBLICATION_COLLECTION}/${PUBLICATION_RKEY}`;

export function isPublishedBlogArticle(article: StandardSiteArticle): boolean {
  return Boolean(
    article.published === true &&
    article.id &&
    article.name &&
    article.name !== '404'
  );
}

export function getDocumentRkey(article: Pick<StandardSiteArticle, 'id' | 'dateAdded' | 'datePublished'>): string {
  const timestamp = article.dateAdded || article.datePublished || PUBLICATION_LAUNCH_ISO;
  return generateDeterministicTid(`${DOCUMENT_COLLECTION}:${article.id}`, timestamp);
}

export function getDocumentAtUri(article: Pick<StandardSiteArticle, 'id' | 'dateAdded' | 'datePublished'>): string {
  return `at://${STANDARD_SITE_DID}/${DOCUMENT_COLLECTION}/${getDocumentRkey(article)}`;
}

/**
 * Strips Markdown and inline HTML syntax down to clean plain text for the
 * Standard.site `textContent` field (used by Bluesky to compute reading time
 * and by Atmosphere indexers for search).
 */
export function markdownToPlainText(markdown: string): string {
  let text = markdown.replace(/\r\n/g, '\n');

  // Strip YAML frontmatter if present.
  text = text.replace(/^---\n[\s\S]*?\n---\n?/, '');

  // Strip HTML comments.
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  // Keep fenced code body text while removing fence delimiters and language tags.
  text = text.replace(/^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm, '$1');

  // Replace Markdown images with their alt text (when non-empty).
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');

  // Replace Markdown links with their visible label.
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // Remove reference-style link definitions.
  text = text.replace(/^\s*\[[^\]]+\]:\s+\S+.*$/gm, '');

  // Strip inline code backticks while preserving the inner code text.
  text = text.replace(/`([^`]+)`/g, '$1');

  // Strip HTML tags while preserving inner text.
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, '');

  // Strip table separator rows and convert pipe separators into spaces.
  text = text.replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, '');
  text = text.replace(/\|/g, ' ');

  // Strip heading prefixes, blockquotes, horizontal rules, and list markers.
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s{0,3}>\s?/gm, '');
  text = text.replace(/^\s{0,3}(?:[-*_]\s*){3,}$/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');

  // Strip bold, italic, and strikethrough emphasis markers.
  text = text.replace(/(\*\*|__)(.*?)\1/g, '$2');
  text = text.replace(/~~(.*?)~~/g, '$1');
  text = text.replace(/(^|[^\w])([*_])([^\s*_][\s\S]*?[^\s*_]|[^\s*_])\2(?=$|[^\w])/g, '$1$3');

  // Normalize whitespace and collapse excess blank lines.
  text = text
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

export function buildPublicationRecord(icon?: AtProtoBlobRef): PublicationRecord {
  const record: PublicationRecord = {
    $type: PUBLICATION_COLLECTION,
    url: STANDARD_SITE_ORIGIN,
    name: 'Sander Elias — Samples & Blog',
    description:
      'Technical articles and interactive Angular demos by Sander Elias covering Angular signals, modern CSS, TypeScript, and the web platform.',
    basicTheme: {
      $type: 'site.standard.theme.basic',
      background: { $type: 'site.standard.theme.color#rgb', r: 22, g: 25, b: 29 },
      foreground: { $type: 'site.standard.theme.color#rgb', r: 233, g: 236, b: 239 },
      accent: { $type: 'site.standard.theme.color#rgb', r: 116, g: 192, b: 252 },
      accentForeground: { $type: 'site.standard.theme.color#rgb', r: 22, g: 25, b: 29 }
    },
    preferences: {
      showInDiscover: true
    }
  };

  if (icon) {
    record.icon = icon;
  }

  return record;
}

export function buildDocumentRecord({
  article,
  textContent,
  coverImage
}: {
  article: StandardSiteArticle;
  textContent?: string;
  coverImage?: AtProtoBlobRef;
}): DocumentRecord {
  const publishedAt = article.datePublished || article.dateAdded || PUBLICATION_LAUNCH_ISO;
  const record: DocumentRecord = {
    $type: DOCUMENT_COLLECTION,
    site: PUBLICATION_AT_URI,
    path: `/blog/${article.name}`,
    title: article.title.trim(),
    publishedAt
  };

  const description = article.description?.trim();
  if (description) {
    record.description = description;
  }

  const tags = (article.tags ?? [])
    .map(tag => tag.trim().replace(/^#+/, ''))
    .filter(Boolean);
  if (tags.length > 0) {
    record.tags = tags;
  }

  if (coverImage) {
    record.coverImage = coverImage;
  }

  const normalizedText = textContent?.trim();
  if (normalizedText) {
    record.textContent = normalizedText;
  }

  return record;
}

/**
 * Inserts or updates Standard.site `<link>` tags right before `</head>` in a
 * prerendered HTML document so non-JS crawlers (including Bluesky) discover
 * the publication and document AT-URIs immediately.
 */
export function injectStandardSiteLinks(
  html: string,
  links: { publicationUri: string; documentUri?: string }
): string {
  const withoutExisting = html.replace(
    /\s*<link\b[^>]*\brel=["']site\.standard\.(?:publication|document)["'][^>]*>/gi,
    ''
  );

  const tags = [`<link rel="site.standard.publication" href="${links.publicationUri}">`];
  if (links.documentUri) {
    tags.push(`<link rel="site.standard.document" href="${links.documentUri}">`);
  }

  if (!withoutExisting.includes('</head>')) {
    return withoutExisting;
  }

  return withoutExisting.replace('</head>', `${tags.join('')}</head>`);
}

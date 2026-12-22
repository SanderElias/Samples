import { createHash } from 'node:crypto';

import type { AtProtoBlobRef } from './atproto-client.ts';

export const standardSiteOrigin = 'https://samples.selias.dev';
export const standardSiteHandle = 'sanderelias.nl';
export const standardSiteDid = 'did:plc:uq4oucupssclrfw4jxsxroab';
export const publicationCollection = 'site.standard.publication';
export const documentCollection = 'site.standard.document';

const publicationLaunchIso = '2025-12-19T00:00:00.000Z';
const tidAlphabet = '234567abcdefghijklmnopqrstuvwxyz';
export const tidPattern =
  /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;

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

interface RgbColor {
  $type: 'site.standard.theme.color#rgb';
  r: number;
  g: number;
  b: number;
}

export interface PublicationRecord {
  $type: 'site.standard.publication';
  url: string;
  name: string;
  description: string;
  icon?: AtProtoBlobRef;
  basicTheme: {
    $type: 'site.standard.theme.basic';
    background: RgbColor;
    foreground: RgbColor;
    accent: RgbColor;
    accentForeground: RgbColor;
  };
  preferences: { showInDiscover: boolean };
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
export function generateDeterministicTid(
  seed: string,
  isoTimestamp: string
): string {
  const parsedMs = Date.parse(isoTimestamp);
  const baseMs =
    Number.isFinite(parsedMs) && parsedMs > 0
      ? parsedMs
      : Date.parse(publicationLaunchIso);

  const hash = createHash('sha256').update(seed, 'utf8').digest();
  const clockId = BigInt(((hash[0] << 8) | hash[1]) & 0x3ff);
  const subMs = BigInt(((hash[2] << 8) | hash[3]) % 1000);
  const timestampUs = BigInt(baseMs) * 1000n + subMs;

  // Mask bit 63 to 0 per the ATProto TID specification.
  const tidInt = ((timestampUs << 10n) | clockId) & ((1n << 63n) - 1n);

  let chars = '';
  for (let shift = 60n; shift >= 0n; shift -= 5n) {
    chars += tidAlphabet[Number((tidInt >> shift) & 31n)];
  }
  if (!tidPattern.test(chars)) {
    throw new Error(`Generated invalid ATProto TID: ${chars}`);
  }
  return chars;
}

export const publicationRkey = generateDeterministicTid(
  `${publicationCollection}:${standardSiteOrigin}`,
  publicationLaunchIso
);

export const publicationAtUri = `at://${standardSiteDid}/${publicationCollection}/${publicationRkey}`;

export function isPublishedBlogArticle(article: StandardSiteArticle): boolean {
  return Boolean(
    article.published === true &&
    article.id &&
    article.name &&
    article.name !== '404'
  );
}

export function getDocumentRkey(
  article: Pick<StandardSiteArticle, 'id' | 'dateAdded' | 'datePublished'>
): string {
  const timestamp =
    article.dateAdded || article.datePublished || publicationLaunchIso;
  return generateDeterministicTid(
    `${documentCollection}:${article.id}`,
    timestamp
  );
}

export function getDocumentAtUri(
  article: Pick<StandardSiteArticle, 'id' | 'dateAdded' | 'datePublished'>
): string {
  return `at://${standardSiteDid}/${documentCollection}/${getDocumentRkey(article)}`;
}

const rgb = (r: number, g: number, b: number): RgbColor => ({
  $type: 'site.standard.theme.color#rgb',
  r,
  g,
  b
});

export function buildPublicationRecord(
  icon?: AtProtoBlobRef
): PublicationRecord {
  const record: PublicationRecord = {
    $type: publicationCollection,
    url: standardSiteOrigin,
    name: 'Sander Elias — Samples & Blog',
    description:
      'Technical articles and interactive Angular demos by Sander Elias covering Angular signals, modern CSS, TypeScript, and the web platform.',
    basicTheme: {
      $type: 'site.standard.theme.basic',
      background: rgb(22, 25, 29),
      foreground: rgb(233, 236, 239),
      accent: rgb(116, 192, 252),
      accentForeground: rgb(22, 25, 29)
    },
    preferences: { showInDiscover: true }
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
  const publishedAt =
    article.datePublished || article.dateAdded || publicationLaunchIso;
  const record: DocumentRecord = {
    $type: documentCollection,
    site: publicationAtUri,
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
  if (!withoutExisting.includes('</head>')) {
    return withoutExisting;
  }

  const tags = [
    `<link rel="site.standard.publication" href="${links.publicationUri}">`
  ];
  if (links.documentUri) {
    tags.push(
      `<link rel="site.standard.document" href="${links.documentUri}">`
    );
  }
  return withoutExisting.replace('</head>', `${tags.join('')}</head>`);
}

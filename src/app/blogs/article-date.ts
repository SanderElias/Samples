import type { Article } from './article.interface';

type DatedArticle = Pick<Article, 'dateAdded' | 'datePublished'>;

/**
 * Returns the canonical display/sort timestamp for an article: its one-time
 * publication timestamp when published, falling back to its immutable creation
 * timestamp (`dateAdded`) for drafts and legacy entries.
 */
export function articleDisplayDate(article: DatedArticle): string {
  return article.datePublished ?? article.dateAdded;
}

/**
 * Comparator that orders articles newest-first by their display date.
 */
export function compareArticlesByDate(
  left: DatedArticle,
  right: DatedArticle
): number {
  return articleDisplayDate(right).localeCompare(articleDisplayDate(left));
}

/**
 * Formats an ISO timestamp in UTC (`medium` style, e.g. `Dec 20, 2025`),
 * returning `undefined` for invalid date strings.
 */
export function formatArticleDate(isoDate: string): string | undefined {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC'
  }).format(parsed);
}

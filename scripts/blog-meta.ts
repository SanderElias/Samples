import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

export interface EditableArticle {
  id: string;
  name: string;
  title: string;
  description: string;
  tags: string[];
  published?: boolean;
  dateAdded: string;
  datePublished?: string;
}

export interface BlogMetaUpdate {
  description: string;
  tags: string[];
  publish?: boolean;
}

const allowedUpdateKeys = new Set(['description', 'tags', 'publish']);
const maxDescriptionLength = 500;
const maxTagsLength = 500;

/**
 * Validates and normalizes a client metadata PATCH payload.
 * Rejects system-managed and Markdown-owned fields (including `title`, which
 * `scripts/blogScan.ts` derives from the Markdown `# H1` heading).
 */
export function parseBlogMetaUpdate(value: unknown): BlogMetaUpdate {
  if (!isRecord(value)) {
    throw new BlogMetaValidationError('The request body must be an object.');
  }
  if (Object.keys(value).some(key => !allowedUpdateKeys.has(key))) {
    throw new BlogMetaValidationError(
      'The update contains unsupported or read-only fields.'
    );
  }

  const description = validateDescription(value.description);
  const tags = validateTags(value.tags);
  const publish = validatePublish(value.publish);

  return { description, tags, publish };
}

/**
 * Reads and structurally validates the article catalog from disk.
 */
export async function readBlogMetadata(
  filePath: string
): Promise<EditableArticle[]> {
  const value: unknown = JSON.parse(await readFile(filePath, 'utf-8'));
  if (!Array.isArray(value) || value.some(article => !isArticle(article))) {
    throw new Error(`Invalid blog metadata in ${filePath}.`);
  }
  return value;
}

/**
 * Persists an article metadata update atomically to `articleList.json`.
 * Preserves immutable/Markdown-owned fields (`id`, `name`, `title`, `dateAdded`)
 * and stamps `datePublished` once on the initial draft -> published transition.
 */
export async function updateBlogMetadata(
  filePath: string,
  articleId: string,
  update: BlogMetaUpdate,
  publishedAt = new Date().toISOString()
): Promise<EditableArticle> {
  const articles = await readBlogMetadata(filePath);
  const articleIndex = articles.findIndex(article => article.id === articleId);
  if (articleIndex === -1) {
    throw new BlogMetaNotFoundError(articleId);
  }

  const current = articles[articleIndex];
  const next: EditableArticle = {
    ...current,
    description: update.description,
    tags: update.tags
  };

  if (update.publish && !current.published) {
    next.published = true;
    next.datePublished = publishedAt;
  }

  articles[articleIndex] = next;
  await writeBlogMetadata(filePath, articles);
  return next;
}

function validateDescription(value: unknown): string {
  if (typeof value !== 'string') {
    throw new BlogMetaValidationError('The description must be a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length > maxDescriptionLength) {
    throw new BlogMetaValidationError(
      `Description must be ${maxDescriptionLength} characters or fewer.`
    );
  }
  return trimmed;
}

function validateTags(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.some(tag => typeof tag !== 'string' || !tag.trim())
  ) {
    throw new BlogMetaValidationError(
      'Tags must be an array of non-empty strings.'
    );
  }
  const normalized = [...new Set(value.map(tag => tag.trim()))];
  if (normalized.join(', ').length > maxTagsLength) {
    throw new BlogMetaValidationError(
      `Tags must be ${maxTagsLength} characters or fewer in total.`
    );
  }
  return normalized;
}

function validatePublish(value: unknown): true | undefined {
  if (value !== undefined && value !== true) {
    throw new BlogMetaValidationError('Publish can only be true.');
  }
  return value;
}

async function writeBlogMetadata(
  filePath: string,
  articles: EditableArticle[]
): Promise<void> {
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(
      temporaryPath,
      `${JSON.stringify(articles, undefined, 2)}\n`,
      'utf-8'
    );
    await rename(temporaryPath, filePath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

function isArticle(value: unknown): value is EditableArticle {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    Array.isArray(value.tags) &&
    value.tags.every(tag => typeof tag === 'string') &&
    (value.published === undefined || typeof value.published === 'boolean') &&
    typeof value.dateAdded === 'string' &&
    (value.datePublished === undefined ||
      typeof value.datePublished === 'string')
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export class BlogMetaValidationError extends Error {
  override name = 'BlogMetaValidationError';
}

export class BlogMetaNotFoundError extends Error {
  override name = 'BlogMetaNotFoundError';

  constructor(articleId: string) {
    super(`Article ${articleId} was not found.`);
  }
}

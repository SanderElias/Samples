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
  title: string;
  description: string;
  tags: string[];
  publish?: boolean;
}

export function parseBlogMetaUpdate(value: unknown): BlogMetaUpdate {
  if (!isRecord(value)) {
    throw new BlogMetaValidationError('The request body must be an object.');
  }

  const { title, description, tags, publish } = value;
  if (typeof title !== 'string' || !title.trim()) {
    throw new BlogMetaValidationError('A non-empty title is required.');
  }
  if (typeof description !== 'string') {
    throw new BlogMetaValidationError('The description must be a string.');
  }
  if (
    !Array.isArray(tags) ||
    tags.some(tag => typeof tag !== 'string' || !tag.trim())
  ) {
    throw new BlogMetaValidationError(
      'Tags must be an array of non-empty strings.'
    );
  }
  if (publish !== undefined && publish !== true) {
    throw new BlogMetaValidationError('Publish can only be true.');
  }

  const allowedKeys = new Set(['title', 'description', 'tags', 'publish']);
  if (Object.keys(value).some(key => !allowedKeys.has(key))) {
    throw new BlogMetaValidationError(
      'The update contains unsupported fields.'
    );
  }

  return {
    title: title.trim(),
    description: description.trim(),
    tags: [...new Set(tags.map(tag => tag.trim()))],
    publish
  };
}

export async function readBlogMetadata(
  filePath: string
): Promise<EditableArticle[]> {
  const value: unknown = JSON.parse(await readFile(filePath, 'utf-8'));
  if (!Array.isArray(value) || value.some(article => !isArticle(article))) {
    throw new Error(`Invalid blog metadata in ${filePath}.`);
  }
  return value;
}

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
    title: update.title,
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

async function writeBlogMetadata(
  filePath: string,
  articles: EditableArticle[]
): Promise<void> {
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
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

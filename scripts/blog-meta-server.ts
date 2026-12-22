import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  BlogMetaNotFoundError,
  BlogMetaValidationError,
  parseBlogMetaUpdate,
  readBlogMetadata,
  updateBlogMetadata
} from './blog-meta.ts';

const host = '127.0.0.1';
const port = 4210;
const defaultArticlesPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '../articles/articleList.json'
);

/**
 * Creates the loopback-only Express API for reading and updating
 * `articles/articleList.json` during local development.
 * Writes are serialized in-process to prevent lost updates on concurrent PATCHes.
 */
export function createBlogMetaServer(filePath = defaultArticlesPath) {
  const server = express();

  server.use(express.json({ limit: '32kb' }));
  server.use('/api/blog-meta', requireLocalRequest);
  server.get('/api/blog-meta/articles', createGetArticlesHandler(filePath));
  server.patch(
    '/api/blog-meta/articles/:articleId',
    createPatchArticleHandler(filePath)
  );
  server.use(handleServerError);

  return server;
}

/**
 * Returns true only for IPv4/IPv6 loopback addresses so LAN clients reaching
 * `ng serve --host 0.0.0.0` cannot read drafts or mutate metadata.
 */
export function isLoopbackAddress(address: string): boolean {
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1'
  );
}

function requireLocalRequest(
  request: Request,
  response: Response,
  next: NextFunction
): void {
  if (!isLocalRequest(request)) {
    response
      .status(403)
      .json({ error: 'Blog metadata is only accessible locally.' });
    return;
  }
  next();
}

function createGetArticlesHandler(filePath: string) {
  return async function handleGetArticles(
    _request: Request,
    response: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      response.json(await readBlogMetadata(filePath));
    } catch (error) {
      next(error);
    }
  };
}

function createPatchArticleHandler(filePath: string) {
  let writeQueue = Promise.resolve();

  return function handlePatchArticle(
    request: Request,
    response: Response,
    next: NextFunction
  ): void {
    let update;
    try {
      update = parseBlogMetaUpdate(request.body);
    } catch (error) {
      next(error);
      return;
    }

    const articleId = String(request.params.articleId ?? '');
    const operation = writeQueue.then(async () => {
      response.json(await updateBlogMetadata(filePath, articleId, update));
    });
    writeQueue = operation.catch(() => undefined);
    operation.catch(next);
  };
}

function handleServerError(
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction
): void {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error instanceof BlogMetaValidationError) {
    response.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof BlogMetaNotFoundError) {
    response.status(404).json({ error: error.message });
    return;
  }
  if (isJsonSyntaxError(error)) {
    response.status(400).json({ error: 'The request body is not valid JSON.' });
    return;
  }
  console.error('Blog metadata server error:', error);
  response.status(500).json({ error: 'Unable to update blog metadata.' });
}

function isJsonSyntaxError(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    'body' in error &&
    'status' in error &&
    error.status === 400
  );
}

function isLocalRequest(request: Request): boolean {
  const forwardedFor = request.headers['x-forwarded-for'];
  if (!forwardedFor) {
    return isLoopbackAddress(request.socket.remoteAddress ?? '');
  }

  const values = Array.isArray(forwardedFor) ? forwardedFor : [forwardedFor];
  const addresses = values.flatMap(value =>
    value.split(',').map(address => address.trim())
  );
  return addresses.length > 0 && addresses.every(isLoopbackAddress);
}

const isEntryPoint =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  createBlogMetaServer().listen(port, host, () => {
    console.log(`Blog metadata server listening on http://${host}:${port}`);
  });
}

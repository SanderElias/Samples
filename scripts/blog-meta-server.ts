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
const articlesPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '../articles/articleList.json'
);

export function createBlogMetaServer() {
  const server = express();
  let writeQueue = Promise.resolve();

  server.use(express.json({ limit: '32kb' }));

  server.get('/api/blog-meta/articles', async (_request, response, next) => {
    try {
      response.json(await readBlogMetadata(articlesPath));
    } catch (error) {
      next(error);
    }
  });

  server.patch(
    '/api/blog-meta/articles/:articleId',
    (request, response, next) => {
      if (!isLocalRequest(request)) {
        response
          .status(403)
          .json({ error: 'Blog metadata can only be changed locally.' });
        return;
      }

      let update;
      try {
        update = parseBlogMetaUpdate(request.body);
      } catch (error) {
        next(error);
        return;
      }

      const articleId = request.params.articleId;
      const operation = writeQueue.then(async () => {
        response.json(
          await updateBlogMetadata(articlesPath, articleId, update)
        );
      });
      writeQueue = operation.catch(() => undefined);
      operation.catch(next);
    }
  );

  server.use((error: unknown, _request, response, next) => {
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
    if (
      error instanceof SyntaxError &&
      'body' in error &&
      'status' in error &&
      error.status === 400
    ) {
      response
        .status(400)
        .json({ error: 'The request body is not valid JSON.' });
      return;
    }
    console.error('Blog metadata server error:', error);
    response.status(500).json({ error: 'Unable to update blog metadata.' });
  });

  return server;
}

export function isLoopbackAddress(address: string): boolean {
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1'
  );
}

function isLocalRequest(request: express.Request): boolean {
  const forwardedFor = request.headers['x-forwarded-for'];
  if (!forwardedFor) {
    return isLoopbackAddress(request.socket.remoteAddress ?? '');
  }

  const addresses =
    typeof forwardedFor === 'string'
      ? forwardedFor.split(',').map(address => address.trim())
      : forwardedFor.flatMap(value =>
          value.split(',').map(address => address.trim())
        );
  return addresses.every(isLoopbackAddress);
}

const isEntryPoint =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  createBlogMetaServer().listen(port, host, () => {
    console.log(`Blog metadata server listening on http://${host}:${port}`);
  });
}

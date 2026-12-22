import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import {
  BlogMetaValidationError,
  parseBlogMetaUpdate,
  updateBlogMetadata
} from './blog-meta.ts';
import {
  createBlogMetaServer,
  isLoopbackAddress,
  isLoopbackHostHeader
} from './blog-meta-server.ts';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map(directory => rm(directory, { force: true, recursive: true }))
  );
});

async function createTempCatalog(articles: unknown[]): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'blog-meta-test-'));
  temporaryDirectories.push(directory);
  const filePath = join(directory, 'articleList.json');
  await writeFile(filePath, `${JSON.stringify(articles, null, 2)}\n`, 'utf-8');
  return filePath;
}

function sendHttpRequest(
  port: number,
  path: string,
  headers: Record<string, string>
): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method: 'GET', headers },
      res => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('blog metadata updates', () => {
  it('recognizes only loopback addresses and host headers as local', () => {
    assert.equal(isLoopbackAddress('127.0.0.1'), true);
    assert.equal(isLoopbackAddress('::1'), true);
    assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true);
    assert.equal(isLoopbackAddress('192.168.1.10'), false);

    assert.equal(isLoopbackHostHeader('127.0.0.1:4210'), true);
    assert.equal(isLoopbackHostHeader('localhost:4204'), true);
    assert.equal(isLoopbackHostHeader('[::1]:4204'), true);
    assert.equal(isLoopbackHostHeader('evil.example:4210'), false);
    assert.equal(isLoopbackHostHeader('localhost.evil.example:4210'), false);
  });

  it('rejects read-only fields (including title), overlong values, and invalid tags', () => {
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          title: 'Markdown owns this',
          description: '',
          tags: []
        }),
      BlogMetaValidationError
    );
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          description: '',
          tags: [],
          dateAdded: '2020-01-01T00:00:00.000Z'
        }),
      BlogMetaValidationError
    );
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          description: 'a'.repeat(501),
          tags: []
        }),
      BlogMetaValidationError
    );
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          description: '',
          tags: ['valid', '']
        }),
      BlogMetaValidationError
    );
  });

  it('preserves title and system-managed fields and sets datePublished once', async () => {
    const filePath = await createTempCatalog([
      {
        id: 'draft-id',
        name: 'draft',
        title: 'Markdown Title',
        description: '',
        tags: [],
        published: false,
        dateAdded: '2026-01-01T00:00:00.000Z'
      }
    ]);

    const publishedAt = '2026-12-22T09:00:00.000Z';
    const published = await updateBlogMetadata(
      filePath,
      'draft-id',
      {
        description: 'Description',
        tags: ['Angular'],
        publish: true
      },
      publishedAt
    );
    assert.equal(published.name, 'draft');
    assert.equal(published.title, 'Markdown Title');
    assert.equal(published.dateAdded, '2026-01-01T00:00:00.000Z');
    assert.equal(published.datePublished, publishedAt);
    assert.equal(published.published, true);

    const savedAgain = await updateBlogMetadata(
      filePath,
      'draft-id',
      {
        description: 'New description',
        tags: ['Signals'],
        publish: true
      },
      '2027-01-01T00:00:00.000Z'
    );
    assert.equal(savedAgain.datePublished, publishedAt);

    const persisted = JSON.parse(await readFile(filePath, 'utf-8'));
    assert.equal(persisted[0].title, 'Markdown Title');
    assert.equal(persisted[0].description, 'New description');
    assert.equal(persisted[0].datePublished, publishedAt);
  });

  it('rejects remote-forwarded and DNS-rebound requests on both GET and PATCH', async () => {
    const filePath = await createTempCatalog([
      {
        id: 'draft-id',
        name: 'draft',
        title: 'Secret Draft',
        description: '',
        tags: [],
        published: false,
        dateAdded: '2026-01-01T00:00:00.000Z'
      }
    ]);

    const server = createBlogMetaServer(filePath).listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const { port } = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${port}/api/blog-meta/articles`;

      const remoteGet = await fetch(baseUrl, {
        headers: { 'x-forwarded-for': '192.168.1.50' }
      });
      assert.equal(remoteGet.status, 403);

      const reboundHostStatus = await sendHttpRequest(
        port,
        '/api/blog-meta/articles',
        { host: `evil.example:${port}` }
      );
      assert.equal(reboundHostStatus, 403);

      const reboundForwardedHost = await fetch(baseUrl, {
        headers: { 'x-forwarded-host': 'evil.example:4204' }
      });
      assert.equal(reboundForwardedHost.status, 403);

      const foreignOrigin = await fetch(baseUrl, {
        headers: { origin: 'https://evil.example' }
      });
      assert.equal(foreignOrigin.status, 403);

      const remotePatch = await fetch(`${baseUrl}/draft-id`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '127.0.0.1, 192.168.1.50'
        },
        body: JSON.stringify({ description: 'Hijack', tags: [] })
      });
      assert.equal(remotePatch.status, 403);

      const proxiedLocalGet = await fetch(baseUrl, {
        headers: {
          'x-forwarded-for': '127.0.0.1',
          'x-forwarded-host': 'localhost:4204',
          origin: 'http://localhost:4204'
        }
      });
      assert.equal(proxiedLocalGet.status, 200);
      const articles = (await proxiedLocalGet.json()) as Array<{ id: string }>;
      assert.equal(articles[0].id, 'draft-id');
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});

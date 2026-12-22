import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import {
  BlogMetaValidationError,
  parseBlogMetaUpdate,
  updateBlogMetadata
} from './blog-meta.ts';
import { isLoopbackAddress } from './blog-meta-server.ts';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map(directory => rm(directory, { force: true, recursive: true }))
  );
});

describe('blog metadata updates', () => {
  it('recognizes only loopback addresses as local', () => {
    assert.equal(isLoopbackAddress('127.0.0.1'), true);
    assert.equal(isLoopbackAddress('::1'), true);
    assert.equal(isLoopbackAddress('192.168.1.10'), false);
  });

  it('rejects unsupported fields and invalid values', () => {
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          title: 'Updated',
          description: '',
          tags: [],
          dateAdded: '2020-01-01T00:00:00.000Z'
        }),
      BlogMetaValidationError
    );
    assert.throws(
      () =>
        parseBlogMetaUpdate({
          title: 'Updated',
          description: '',
          tags: ['valid', '']
        }),
      BlogMetaValidationError
    );
  });

  it('preserves system-managed fields and sets the publication date once', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'blog-meta-test-'));
    temporaryDirectories.push(directory);
    const filePath = join(directory, 'articleList.json');
    await writeFile(
      filePath,
      JSON.stringify([
        {
          id: 'draft-id',
          name: 'draft',
          title: 'Draft',
          description: '',
          tags: [],
          published: false,
          dateAdded: '2026-01-01T00:00:00.000Z'
        }
      ])
    );

    const publishedAt = '2026-12-22T09:00:00.000Z';
    const published = await updateBlogMetadata(
      filePath,
      'draft-id',
      {
        title: 'Updated draft',
        description: 'Description',
        tags: ['Angular'],
        publish: true
      },
      publishedAt
    );
    assert.equal(published.name, 'draft');
    assert.equal(published.dateAdded, '2026-01-01T00:00:00.000Z');
    assert.equal(published.datePublished, publishedAt);
    assert.equal(published.published, true);

    const savedAgain = await updateBlogMetadata(
      filePath,
      'draft-id',
      {
        title: 'Updated again',
        description: 'New description',
        tags: ['Signals'],
        publish: true
      },
      '2027-01-01T00:00:00.000Z'
    );
    assert.equal(savedAgain.datePublished, publishedAt);

    const persisted = JSON.parse(await readFile(filePath, 'utf-8'));
    assert.equal(persisted[0].title, 'Updated again');
    assert.equal(persisted[0].datePublished, publishedAt);
  });
});

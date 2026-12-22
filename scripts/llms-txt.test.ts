import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildLlmsTxt } from './generate-llms-txt.ts';

describe('buildLlmsTxt', () => {
  it('generates an H1, blockquote summary, published articles newest-first, and excludes drafts and 404', () => {
    const output = buildLlmsTxt({
      articles: [
        {
          id: '404id',
          name: '404',
          title: 'Article not found.',
          published: false
        },
        {
          id: 'draftId',
          name: 'secret-draft',
          title: 'Secret Draft',
          description: 'Do not publish.',
          published: false,
          dateAdded: '2026-12-01T00:00:00.000Z'
        },
        {
          id: 'oldId',
          name: 'older-post',
          title: 'Older Post',
          description: 'First published article.',
          published: true,
          datePublished: '2025-12-19T09:22:38.000Z'
        },
        {
          id: 'newId',
          name: 'newer-post',
          title: 'Newer Post',
          description: 'Latest article.',
          published: true,
          datePublished: '2026-11-01T09:00:00.000Z'
        }
      ],
      routes: [
        { path: '/blog', title: 'Blog', description: '' },
        { path: '/routeList', title: 'Route List', description: '' },
        { path: '/clock', title: 'Analog Clock', description: 'Canvas clock demo.' },
        { path: '/bintree', title: 'Binary tree', description: '' }
      ]
    });

    assert.match(output, /^# Sander Elias — Angular Samples & Blog\n\n> /);
    assert.ok(
      output.includes(
        '- [Newer Post](https://samples.selias.dev/blog/newer-post): Latest article. ([markdown](https://samples.selias.dev/assets/articles/newer-post.md))'
      )
    );
    assert.ok(
      output.indexOf('newer-post') < output.indexOf('older-post'),
      'expected newer published articles before older ones'
    );
    assert.ok(!output.includes('secret-draft'));
    assert.ok(!output.includes('Article not found'));
    assert.ok(
      output.includes(
        '- [Analog Clock](https://samples.selias.dev/clock): Canvas clock demo.'
      )
    );
    assert.ok(
      output.includes('- [Binary tree](https://samples.selias.dev/bintree)\n')
    );
  });
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  buildDocumentRecord,
  buildPublicationRecord,
  generateDeterministicTid,
  getDocumentAtUri,
  getDocumentRkey,
  injectStandardSiteLinks,
  isPublishedBlogArticle,
  markdownToPlainText,
  PUBLICATION_AT_URI,
  PUBLICATION_RKEY,
  STANDARD_SITE_DID,
  TID_PATTERN
} from './standard-site.ts';

test('deterministic TIDs are spec-compliant, stable, and collision-free for identical timestamps', () => {
  assert.match(PUBLICATION_RKEY, TID_PATTERN);
  assert.equal(
    PUBLICATION_AT_URI,
    `at://${STANDARD_SITE_DID}/site.standard.publication/${PUBLICATION_RKEY}`
  );

  const tidA = generateDeterministicTid('site.standard.document:id-a', '2025-12-19T09:22:38.000Z');
  const tidB = generateDeterministicTid('site.standard.document:id-b', '2025-12-19T09:22:38.000Z');
  const tidARepeat = generateDeterministicTid('site.standard.document:id-a', '2025-12-19T09:22:38.000Z');

  assert.match(tidA, TID_PATTERN);
  assert.match(tidB, TID_PATTERN);
  assert.equal(tidA, tidARepeat);
  assert.notEqual(tidA, tidB);
});

test('src/.well-known/site.standard.publication matches PUBLICATION_AT_URI', async () => {
  const filePath = resolve(process.cwd(), 'src/.well-known/site.standard.publication');
  const content = (await readFile(filePath, 'utf8')).trim();
  assert.equal(content, PUBLICATION_AT_URI);
});

test('markdownToPlainText strips Markdown formatting while preserving readable article text', () => {
  const md = [
    '---',
    'title: Ignored Frontmatter',
    '---',
    '# Hello **World**',
    '',
    'Read [the docs](https://example.com) and use `signal()` in Angular.',
    '',
    '> A helpful quote',
    '',
    '```ts',
    'const count = signal(0);',
    '```',
    '',
    '- First item',
    '- Second *italic* item'
  ].join('\n');

  const plain = markdownToPlainText(md);
  assert.doesNotMatch(plain, /Ignored Frontmatter/);
  assert.doesNotMatch(plain, /```/);
  assert.doesNotMatch(plain, /\*\*World\*\*/);
  assert.doesNotMatch(plain, /https:\/\/example\.com/);
  assert.match(plain, /Hello World/);
  assert.match(plain, /Read the docs and use signal\(\) in Angular\./);
  assert.match(plain, /const count = signal\(0\);/);
  assert.match(plain, /Second italic item/);
});

test('buildPublicationRecord and buildDocumentRecord satisfy Standard.site lexicon rules', () => {
  const pub = buildPublicationRecord();
  assert.equal(pub.$type, 'site.standard.publication');
  assert.equal(pub.url, 'https://samples.selias.dev');
  assert.equal(pub.preferences.showInDiscover, true);

  const article = {
    id: 'w2jw3vjIgFcpjrmo',
    name: 'about',
    title: "What's this all 'bout?",
    description: 'A quick hello.',
    tags: ['#angular', 'signals'],
    published: true,
    dateAdded: '2025-12-19T05:57:13.532Z',
    datePublished: '2025-12-19T09:22:38.000Z'
  };

  assert.equal(isPublishedBlogArticle(article), true);
  assert.equal(isPublishedBlogArticle({ ...article, published: false }), false);
  assert.equal(isPublishedBlogArticle({ ...article, name: '404' }), false);

  const doc = buildDocumentRecord({ article, textContent: 'Plain body text' });
  assert.equal(doc.$type, 'site.standard.document');
  assert.equal(doc.site, PUBLICATION_AT_URI);
  assert.equal(doc.path, '/blog/about');
  assert.deepEqual(doc.tags, ['angular', 'signals']);
  assert.equal(doc.textContent, 'Plain body text');
  assert.match(getDocumentRkey(article), TID_PATTERN);
  assert.match(getDocumentAtUri(article), /^at:\/\/did:plc:uq4oucupssclrfw4jxsxroab\/site\.standard\.document\/[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/);
});

test('injectStandardSiteLinks inserts publication and document links idempotently before </head>', () => {
  const html = '<html><head><title>Test</title></head><body>Hi</body></html>';
  const docUri = 'at://did:plc:uq4oucupssclrfw4jxsxroab/site.standard.document/3macf352s6kzk';

  const once = injectStandardSiteLinks(html, {
    publicationUri: PUBLICATION_AT_URI,
    documentUri: docUri
  });
  const twice = injectStandardSiteLinks(once, {
    publicationUri: PUBLICATION_AT_URI,
    documentUri: docUri
  });

  assert.equal(once, twice);
  assert.match(once, new RegExp(`<link rel="site\\.standard\\.publication" href="${PUBLICATION_AT_URI}">`));
  assert.match(once, new RegExp(`<link rel="site\\.standard\\.document" href="${docUri}">`));
});

import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  getDocumentAtUri,
  injectStandardSiteLinks,
  isPublishedBlogArticle,
  PUBLICATION_AT_URI,
  type StandardSiteArticle
} from './standard-site.ts';

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Post-processes prerendered blog HTML pages in `dist/samples/browser/blog`
 * to inject Standard.site `<link>` tags for Bluesky / Atmosphere verification:
 * - `/blog/index.html` receives `<link rel="site.standard.publication">`
 * - Published `/blog/<slug>/index.html` (and `/blog/<id>/index.html`) receive
 *   both `site.standard.publication` and `site.standard.document`.
 * - Unpublished drafts are intentionally left without document link tags.
 */
async function main() {
  const workspaceRoot = process.cwd();
  const articlesPath = resolve(workspaceRoot, 'articles/articleList.json');
  const distBrowser = resolve(workspaceRoot, 'dist/samples/browser');
  const distBlog = resolve(distBrowser, 'blog');
  const wellKnownPath = resolve(distBrowser, '.well-known/site.standard.publication');

  const rawArticles = await readFile(articlesPath, 'utf8');
  const articles = JSON.parse(rawArticles) as StandardSiteArticle[];
  const publishedArticles = articles.filter(isPublishedBlogArticle);

  let updatedPages = 0;

  const blogIndexPath = resolve(distBlog, 'index.html');
  if (await fileExists(blogIndexPath)) {
    const html = await readFile(blogIndexPath, 'utf8');
    const updated = injectStandardSiteLinks(html, {
      publicationUri: PUBLICATION_AT_URI
    });
    if (updated !== html) {
      await writeFile(blogIndexPath, updated, 'utf8');
      updatedPages += 1;
    }
  }

  for (const article of publishedArticles) {
    const documentUri = getDocumentAtUri(article);
    const candidatePaths = [
      resolve(distBlog, article.name, 'index.html'),
      resolve(distBlog, article.id, 'index.html')
    ];

    for (const filePath of candidatePaths) {
      if (!(await fileExists(filePath))) {
        continue;
      }
      const html = await readFile(filePath, 'utf8');
      const updated = injectStandardSiteLinks(html, {
        publicationUri: PUBLICATION_AT_URI,
        documentUri
      });
      if (updated !== html) {
        await writeFile(filePath, updated, 'utf8');
        updatedPages += 1;
      }
    }
  }

  if (await fileExists(wellKnownPath)) {
    const wellKnown = (await readFile(wellKnownPath, 'utf8')).trim();
    if (wellKnown !== PUBLICATION_AT_URI) {
      throw new Error(
        `Mismatch in .well-known/site.standard.publication: expected ${PUBLICATION_AT_URI}, found ${wellKnown}`
      );
    }
  } else {
    throw new Error(`Missing ${wellKnownPath} in build output.`);
  }

  console.log(
    `Applied Standard.site links to ${updatedPages} prerendered blog HTML files (${publishedArticles.length} published articles).`
  );
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  getDocumentAtUri,
  injectStandardSiteLinks,
  isPublishedBlogArticle,
  publicationAtUri,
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

async function updateHtmlLinks(
  filePath: string,
  links: { publicationUri: string; documentUri?: string }
): Promise<boolean> {
  if (!(await fileExists(filePath))) {
    return false;
  }
  const html = await readFile(filePath, 'utf8');
  const updated = injectStandardSiteLinks(html, links);
  if (updated === html) {
    return false;
  }
  await writeFile(filePath, updated, 'utf8');
  return true;
}

async function verifyWellKnownFile(distBrowser: string): Promise<void> {
  const wellKnownPath = resolve(
    distBrowser,
    '.well-known/site.standard.publication'
  );
  if (!(await fileExists(wellKnownPath))) {
    throw new Error(`Missing ${wellKnownPath} in build output.`);
  }
  const wellKnown = (await readFile(wellKnownPath, 'utf8')).trim();
  if (wellKnown !== publicationAtUri) {
    throw new Error(
      `Mismatch in .well-known/site.standard.publication: expected ${publicationAtUri}, found ${wellKnown}`
    );
  }
}

/**
 * Post-processes prerendered blog HTML pages in `dist/samples/browser/blog`
 * to inject Standard.site `<link>` tags for Bluesky / Atmosphere verification:
 * - `/blog/index.html` receives `<link rel="site.standard.publication">`
 * - Published `/blog/<slug>/index.html` and `/blog/<id>/index.html` receive
 *   both `site.standard.publication` and `site.standard.document`.
 * - Unpublished drafts are intentionally left without document link tags.
 */
async function main(): Promise<void> {
  const workspaceRoot = process.cwd();
  const articlesPath = resolve(workspaceRoot, 'articles/articleList.json');
  const distBrowser = resolve(workspaceRoot, 'dist/samples/browser');
  const distBlog = resolve(distBrowser, 'blog');

  const articles = JSON.parse(
    await readFile(articlesPath, 'utf8')
  ) as StandardSiteArticle[];
  const publishedArticles = articles.filter(isPublishedBlogArticle);

  let updatedPages = 0;
  if (
    await updateHtmlLinks(resolve(distBlog, 'index.html'), {
      publicationUri: publicationAtUri
    })
  ) {
    updatedPages += 1;
  }

  for (const article of publishedArticles) {
    const links = {
      publicationUri: publicationAtUri,
      documentUri: getDocumentAtUri(article)
    };
    for (const segment of [article.name, article.id]) {
      if (
        await updateHtmlLinks(resolve(distBlog, segment, 'index.html'), links)
      ) {
        updatedPages += 1;
      }
    }
  }

  await verifyWellKnownFile(distBrowser);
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

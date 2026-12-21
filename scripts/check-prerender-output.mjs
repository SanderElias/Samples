import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const workspaceRoot = process.cwd();
const articleListPath = resolve(workspaceRoot, 'articles/articleList.json');
const distBrowserBlog = resolve(workspaceRoot, 'dist/samples/browser/blog');

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function collectExpectedSlugs(articles) {
  const slugs = [];
  for (const article of articles) {
    if (!article?.id) {
      continue;
    }
    slugs.push(article.id);
    if (article.published && article.name) {
      slugs.push(article.name);
    }
  }
  return slugs;
}

async function main() {
  const raw = await readFile(articleListPath, 'utf8');
  const articles = JSON.parse(raw);
  const missing = [];

  if (!(await exists(resolve(distBrowserBlog, 'index.html')))) {
    missing.push('/blog');
  }

  const expectedSlugs = collectExpectedSlugs(articles);
  for (const slug of expectedSlugs) {
    const filePath = resolve(distBrowserBlog, slug, 'index.html');
    if (!(await exists(filePath))) {
      missing.push(`/blog/${slug}`);
    }
  }

  if (missing.length) {
    console.error('Prerender verification failed — missing pages:');
    for (const item of missing) {
      console.error('  -', item);
    }
    process.exit(1);
  }

  const seoFailures = await verifySeoMetadata(articles);
  if (seoFailures.length) {
    console.error('Prerender SEO verification failed:');
    for (const failure of seoFailures) {
      console.error('  -', failure);
    }
    process.exit(1);
  }

  console.log(
    `Prerender verification OK — /blog and ${expectedSlugs.length} article routes present with SEO tags.`
  );
}

async function verifySeoMetadata(articles) {
  const failures = [];
  const published = articles.find(item => item?.published && item.name);
  const draft = articles.find(item => item && !item.published && item.id);

  if (published) {
    const html = await readFile(
      resolve(distBrowserBlog, published.name, 'index.html'),
      'utf8'
    );
    if (!html.includes('name="description"')) {
      failures.push(`/blog/${published.name} missing meta name="description"`);
    }
    if (!html.includes('property="og:title"')) {
      failures.push(`/blog/${published.name} missing meta property="og:title"`);
    }
    if (!html.includes('name="twitter:card"')) {
      failures.push(`/blog/${published.name} missing meta name="twitter:card"`);
    }
    if (
      !html.includes(
        `rel="canonical" href="https://samples.selias.dev/blog/${published.name}"`
      )
    ) {
      failures.push(`/blog/${published.name} missing canonical slug link`);
    }
  }

  if (draft) {
    const html = await readFile(
      resolve(distBrowserBlog, draft.id, 'index.html'),
      'utf8'
    );
    if (!html.includes('content="noindex, nofollow"')) {
      failures.push(`/blog/${draft.id} draft missing robots noindex`);
    }
  }

  return failures;
}

main().catch(err => {
  console.error(err);
  process.exit(2);
});

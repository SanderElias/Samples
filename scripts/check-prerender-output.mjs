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

  const staticFailures = await verifyStaticFiles(articles);
  if (staticFailures.length) {
    console.error('Static output verification failed:');
    for (const failure of staticFailures) {
      console.error('  -', failure);
    }
    process.exit(1);
  }

  console.log(
    `Prerender verification OK — /blog, ${expectedSlugs.length} article routes, 404.html, and llms.txt verified.`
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
    if (!html.includes('rel="site.standard.publication"')) {
      failures.push(`/blog/${published.name} missing site.standard.publication link`);
    }
    if (!html.includes('rel="site.standard.document"')) {
      failures.push(`/blog/${published.name} missing site.standard.document link`);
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
    if (html.includes('rel="site.standard.document"')) {
      failures.push(`/blog/${draft.id} draft unexpectedly has site.standard.document link`);
    }
  }

  return failures;
}

async function verifyStaticFiles(articles) {
  const failures = [];
  const distBrowser = resolve(workspaceRoot, 'dist/samples/browser');
  const notFoundPath = resolve(distBrowser, '404.html');
  const llmsPath = resolve(distBrowser, 'llms.txt');
  const standardSitePath = resolve(distBrowser, '.well-known/site.standard.publication');

  if (!(await exists(notFoundPath))) {
    failures.push('dist/samples/browser/404.html is missing');
  }

  if (!(await exists(standardSitePath))) {
    failures.push('dist/samples/browser/.well-known/site.standard.publication is missing');
  } else {
    const atUri = (await readFile(standardSitePath, 'utf8')).trim();
    if (!/^at:\/\/did:plc:[a-z2-7]+\/site\.standard\.publication\/[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/.test(atUri)) {
      failures.push(`.well-known/site.standard.publication has invalid AT-URI: ${atUri}`);
    }
  }

  if (!(await exists(llmsPath))) {
    failures.push('dist/samples/browser/llms.txt is missing');
    return failures;
  }

  const llms = await readFile(llmsPath, 'utf8');
  if (!/^#\s+.+/m.test(llms)) {
    failures.push('llms.txt is missing an H1 header');
  }
  if (!/\[[^\]]+\]\(https:\/\/[^)]+\)/.test(llms)) {
    failures.push('llms.txt is missing Markdown links');
  }

  const draft = articles.find(item => item && !item.published && item.name && item.name !== '404');
  if (draft && llms.includes(`/blog/${draft.name}`)) {
    failures.push(`llms.txt leaked unpublished draft /blog/${draft.name}`);
  }

  return failures;
}

main().catch(err => {
  console.error(err);
  process.exit(2);
});

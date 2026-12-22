import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const defaultSiteOrigin = 'https://samples.selias.dev';

export interface ArticleEntry {
  id: string;
  name: string;
  title: string;
  description?: string;
  published?: boolean;
  dateAdded?: string;
  datePublished?: string;
}

export interface RouteEntry {
  path: string;
  title: string;
  description?: string;
}

/**
 * Generates a spec-compliant `/llms.txt` Markdown index from published blog
 * articles and non-blog Angular sample routes. Excludes unpublished drafts and
 * the internal `404` article so only public canonical content is advertised.
 */
export function buildLlmsTxt({
  articles,
  routes,
  siteOrigin = defaultSiteOrigin
}: {
  articles: ArticleEntry[];
  routes: RouteEntry[];
  siteOrigin?: string;
}): string {
  const origin = siteOrigin.replace(/\/+$/, '');
  const publishedArticles = articles
    .filter(article => article.published === true && article.name && article.name !== '404')
    .sort((a, b) => {
      const dateA = a.datePublished || a.dateAdded || '';
      const dateB = b.datePublished || b.dateAdded || '';
      return dateB.localeCompare(dateA);
    });

  const sampleRoutes = routes
    .filter(
      route =>
        route.path &&
        route.title &&
        route.path !== '/routeList' &&
        !route.path.startsWith('/blog')
    )
    .sort((a, b) => a.title.localeCompare(b.title));

  const lines: string[] = [
    '# Sander Elias — Angular Samples & Blog',
    '',
    '> Technical articles and interactive Angular demos by Sander Elias covering Angular signals, modern CSS, TypeScript, and the web platform.',
    '',
    '## Blog',
    '',
    `- [Blog Home](${origin}/blog): Overview of all published articles on Angular, CSS, and the web platform.`
  ];

  for (const article of publishedArticles) {
    const pageUrl = `${origin}/blog/${article.name}`;
    const mdUrl = `${origin}/assets/articles/${article.name}.md`;
    const desc = article.description?.trim();
    const detail = desc
      ? `: ${desc} ([markdown](${mdUrl}))`
      : ` ([markdown](${mdUrl}))`;
    lines.push(`- [${article.title}](${pageUrl})${detail}`);
  }

  lines.push(
    '',
    '## Optional',
    '',
    `- [All Angular Samples](${origin}/routeList): Directory of interactive Angular demos and experiments.`
  );

  for (const route of sampleRoutes) {
    const normalizedPath = route.path.startsWith('/') ? route.path : `/${route.path}`;
    const desc = route.description?.trim();
    const detail = desc ? `: ${desc}` : '';
    lines.push(`- [${route.title}](${origin}${normalizedPath})${detail}`);
  }

  return `${lines.join('\n')}\n`;
}

async function main() {
  const workspaceRoot = process.cwd();
  const articlesPath = resolve(workspaceRoot, 'articles/articleList.json');
  const routesPath = resolve(workspaceRoot, 'src/assets/routes.json');
  const outputPath = resolve(workspaceRoot, 'dist/samples/browser/llms.txt');

  const [articlesRaw, routesRaw] = await Promise.all([
    readFile(articlesPath, 'utf8'),
    readFile(routesPath, 'utf8')
  ]);

  const articles = JSON.parse(articlesRaw) as ArticleEntry[];
  const routes = JSON.parse(routesRaw) as RouteEntry[];
  const content = buildLlmsTxt({ articles, routes });

  await writeFile(outputPath, content, 'utf8');
  console.log(`Generated ${outputPath} (${content.length} bytes).`);
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

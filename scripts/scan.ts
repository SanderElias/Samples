import { constants, existsSync } from 'node:fs';
import { access, copyFile, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import type { DiscoveredRoute } from './routeTraverse.ts';
import { traverseRoutes } from './routeTraverse.ts';
import type { CaptureSuccess } from './snapshots.ts';
import {
  captureSnapshots,
  hasPlaywrightChromium,
  snapshotFileSlug
} from './snapshots.ts';

export interface RouteCatalogEntry {
  path: string;
  modulePath: string;
  gitFolder: string;
  title: string;
  largeImage?: string;
  description: string;
}

export interface ArticleCatalogEntry {
  id: string;
  name: string;
  title: string;
  description?: string;
  published?: boolean;
}

interface InternalDiscoveredRoute {
  path: string;
  modulePath: string;
  gitFolder: string;
  title?: string;
  description?: string;
  canonicalImage?: string;
  capturePath?: string;
}

export interface SnapshotPlanTarget {
  fileName: string;
  capturePath: string;
  largeImage: string;
  routes: RouteCatalogEntry[];
}

const gitBase = 'https://github.com/SanderElias/Samples/tree/main';

/**
 * Merges traversed Angular routes and blog articles with existing `routes.json`
 * entries, sharing one canonical snapshot image between a published article's
 * ID and slug routes.
 */
export function mergeRouteCatalog({
  traversedRoutes,
  articles,
  existingRoutes,
  baseRepoUrl = gitBase
}: {
  traversedRoutes: DiscoveredRoute[];
  articles: ArticleCatalogEntry[];
  existingRoutes: RouteCatalogEntry[];
  baseRepoUrl?: string;
}): { routes: RouteCatalogEntry[]; staleImages: Set<string> } {
  const existingByPath = new Map(
    existingRoutes.map(route => [route.path, route])
  );
  const discoveredByPath = new Map<string, InternalDiscoveredRoute>();
  const staleImages = new Set<string>();

  for (const route of traversedRoutes) {
    discoveredByPath.set(route.path, {
      ...route,
      gitFolder: `${baseRepoUrl}${route.modulePath}`
    });
  }

  for (const article of articles) {
    for (const blogRoute of buildBlogRouteEntries(article, baseRepoUrl)) {
      discoveredByPath.set(blogRoute.path, blogRoute);
    }
  }

  const merged: RouteCatalogEntry[] = [];
  for (const route of discoveredByPath.values()) {
    const existing = existingByPath.get(route.path);
    const { entry, isStale } = mergeSingleRoute(route, existing);
    if (isStale && entry.largeImage) {
      staleImages.add(entry.largeImage);
    }
    merged.push(entry);
  }

  // Keep historical entries from routes.json that weren't re-discovered so
  // external links or manual overrides aren't silently dropped.
  for (const oldRoute of existingRoutes) {
    if (!discoveredByPath.has(oldRoute.path)) {
      merged.push(oldRoute);
    }
  }

  merged.sort((a, b) => a.path.localeCompare(b.path));
  return { routes: merged, staleImages };
}

function buildBlogRouteEntries(
  article: ArticleCatalogEntry,
  baseRepoUrl: string
): InternalDiscoveredRoute[] {
  const canonicalSlug = article.published ? article.name : article.id;
  const canonicalImage = `/assets/snapshots/blog-${canonicalSlug}.png`;
  const sharedFields = {
    modulePath: `/articles/${article.name}.md`,
    gitFolder: `${baseRepoUrl}/articles/`,
    title: article.title,
    description: article.description ?? '',
    canonicalImage,
    capturePath: `/blog/${canonicalSlug}`
  };

  const entries: InternalDiscoveredRoute[] = [
    { path: `/blog/${article.id}`, ...sharedFields }
  ];
  if (article.published && article.name) {
    entries.push({ path: `/blog/${article.name}`, ...sharedFields });
  }
  return entries;
}

function mergeSingleRoute(
  discovered: InternalDiscoveredRoute,
  existing: RouteCatalogEntry | undefined
): { entry: RouteCatalogEntry; isStale: boolean } {
  const isBlogArticle = discovered.path.startsWith('/blog/');
  const titleChanged = Boolean(
    isBlogArticle && existing && existing.title !== discovered.title
  );

  const entry: RouteCatalogEntry = existing
    ? {
        ...existing,
        modulePath: discovered.modulePath,
        gitFolder: discovered.gitFolder
      }
    : {
        path: discovered.path,
        modulePath: discovered.modulePath,
        gitFolder: discovered.gitFolder,
        title: discovered.title ?? '',
        description: discovered.description ?? ''
      };

  if (isBlogArticle) {
    entry.title = discovered.title ?? entry.title;
    entry.description = discovered.description || entry.description || '';
    entry.largeImage = discovered.canonicalImage;
  } else {
    entry.description ??= '';
  }

  return { entry, isStale: titleChanged };
}

/**
 * Resolves the deduplicated list of snapshot targets that need to be captured
 * (missing files, title-invalidated images, or all routes when `force` is set).
 */
export async function collectCaptureTargets(
  routes: RouteCatalogEntry[],
  options: {
    srcDir: string;
    force?: boolean;
    onlyPrefix?: string;
    staleImages?: Set<string>;
  }
): Promise<SnapshotPlanTarget[]> {
  const {
    srcDir,
    force = false,
    onlyPrefix = '',
    staleImages = new Set<string>()
  } = options;
  const targetsByFile = new Map<string, SnapshotPlanTarget>();

  for (const route of routes) {
    if (onlyPrefix && !route.path.startsWith(onlyPrefix)) {
      continue;
    }

    const expectedImage = expectedImagePath(route);
    const fileName = expectedImage.split('/').pop()!;
    const diskPath = join(srcDir, expectedImage);
    const needsCapture =
      force ||
      staleImages.has(expectedImage) ||
      !route.largeImage ||
      !(await fileExists(diskPath));

    if (!needsCapture) {
      continue;
    }

    const existingTarget = targetsByFile.get(fileName);
    if (existingTarget) {
      existingTarget.routes.push(route);
      // Prefer capturing the human-readable slug URL when an article has both.
      if (
        route.path.startsWith('/blog/') &&
        route.path === `/blog/${fileName.replace(/^blog-|\.png$/g, '')}`
      ) {
        existingTarget.capturePath = route.path;
      }
      continue;
    }

    targetsByFile.set(fileName, {
      fileName,
      capturePath: route.path,
      largeImage: expectedImage,
      routes: [route]
    });
  }

  return [...targetsByFile.values()];
}

function expectedImagePath(route: RouteCatalogEntry): string {
  if (route.largeImage) {
    return route.largeImage;
  }
  return `/assets/snapshots/${snapshotFileSlug(route.path)}.png`;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function parseCliOptions(argv: string[]) {
  // pnpm forwards a leading '--' literally into scripts, which would cause
  // parseArgs to stop parsing flags that follow it.
  const normalizedArgv = argv[0] === '--' ? argv.slice(1) : argv;
  const { values } = parseArgs({
    args: normalizedArgv,
    options: {
      auto: { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      'sync-only': { type: 'boolean', default: false },
      only: { type: 'string', default: '' },
      url: { type: 'string', default: '' }
    },
    strict: false
  });

  return {
    auto: Boolean(values.auto),
    check: Boolean(values.check),
    force: Boolean(values.force),
    syncOnly: Boolean(values['sync-only']),
    onlyPrefix: typeof values.only === 'string' ? values.only : '',
    baseUrl:
      typeof values.url === 'string' && values.url ? values.url : undefined
  };
}

async function runCli(): Promise<void> {
  const cli = parseCliOptions(process.argv.slice(2));
  if (cli.baseUrl && !cli.check && !cli.syncOnly) {
    console.warn(
      `Warning: capturing from --url (${cli.baseUrl}). Dev servers (e.g. ng serve) run in dev mode and will leak unpublished draft articles into blog snapshots. Omit --url to capture from the production build instead.`
    );
  }
  const rootDir = process.cwd();
  const srcDir = join(rootDir, 'src');
  const distDir = join(rootDir, 'dist/samples/browser');
  const routesFile = join(srcDir, 'assets/routes.json');
  const articlesFile = join(rootDir, 'articles/articleList.json');

  const existingRaw = await readFile(routesFile, 'utf8');
  const existingRoutes = JSON.parse(existingRaw) as RouteCatalogEntry[];
  const articles = JSON.parse(
    await readFile(articlesFile, 'utf8')
  ) as ArticleCatalogEntry[];
  const traversedRoutes = await traverseRoutes(
    join(rootDir, 'src/app/routes.ts'),
    '',
    [],
    { rootDir }
  );

  const { routes: mergedRoutes, staleImages } = mergeRouteCatalog({
    traversedRoutes,
    articles,
    existingRoutes
  });

  const targets = await collectCaptureTargets(mergedRoutes, {
    srcDir,
    force: cli.force,
    onlyPrefix: cli.onlyPrefix,
    staleImages
  });

  if (cli.check) {
    await verifyNoMissingSnapshots(mergedRoutes, existingRaw, targets);
    return;
  }

  if (targets.length === 0 || cli.syncOnly) {
    await persistRoutesIfChanged(
      routesFile,
      existingRaw,
      mergedRoutes,
      distDir
    );
    console.log(
      targets.length === 0
        ? `Snapshots OK — all ${mergedRoutes.length} routes have thumbnails.`
        : `Synced ${mergedRoutes.length} routes (skipped ${targets.length} missing snapshots).`
    );
    return;
  }

  if (!hasPlaywrightChromium()) {
    reportMissingChromium(targets, cli.auto);
    process.exit(1);
  }

  console.log(`Capturing ${targets.length} snapshot(s)...`);
  const mirrorDir = existsSync(join(distDir, 'assets/snapshots'))
    ? join(distDir, 'assets/snapshots')
    : undefined;

  const { captured, failed } = await captureSnapshots(targets, {
    rootDir,
    distDir,
    mirrorDir,
    baseUrl: cli.baseUrl
  });

  applyCaptureResults(targets, captured);
  await persistRoutesIfChanged(routesFile, existingRaw, mergedRoutes, distDir);

  if (failed.length > 0) {
    console.error(`Snapshot capture failed for ${failed.length} route(s):`);
    for (const item of failed) {
      console.error(`  - ${item.capturePath}: ${item.error}`);
    }
    process.exit(1);
  }

  console.log(`Captured ${captured.length} snapshot(s) cleanly.`);
}

async function verifyNoMissingSnapshots(
  mergedRoutes: RouteCatalogEntry[],
  existingRaw: string,
  targets: SnapshotPlanTarget[]
): Promise<void> {
  const nextRaw = `${JSON.stringify(mergedRoutes, null, 2)}\n`;
  const routesOutOfSync = nextRaw.trim() !== existingRaw.trim();

  if (targets.length === 0 && !routesOutOfSync) {
    console.log(
      `Snapshot check OK — all ${mergedRoutes.length} routes synced with thumbnails.`
    );
    return;
  }

  if (targets.length > 0) {
    console.error('Missing snapshot thumbnails:');
    for (const target of targets) {
      console.error(`  - ${target.capturePath} (${target.largeImage})`);
    }
  }
  if (routesOutOfSync) {
    console.error(
      'src/assets/routes.json is out of sync with routes/articles.'
    );
  }
  console.error("Run 'pnpm snapshots' to update routes.json and thumbnails.");
  process.exit(1);
}

function reportMissingChromium(
  targets: SnapshotPlanTarget[],
  isAutoMode: boolean
): void {
  console.error(
    `Missing ${targets.length} snapshot thumbnail(s), and Playwright Chromium is not installed:`
  );
  for (const target of targets) {
    console.error(`  - ${target.capturePath} (${target.largeImage})`);
  }
  const hint = isAutoMode
    ? "Run 'pnpm snapshots' locally and commit the generated thumbnails."
    : "Install Chromium with 'pnpm exec playwright install chromium' and re-run 'pnpm snapshots'.";
  console.error(hint);
}

function applyCaptureResults(
  targets: SnapshotPlanTarget[],
  captured: CaptureSuccess[]
): void {
  const byFile = new Map(captured.map(item => [item.fileName, item]));
  for (const target of targets) {
    const result = byFile.get(target.fileName);
    if (!result) {
      continue;
    }
    for (const route of target.routes) {
      route.largeImage = result.largeImage;
      if (!route.title && result.detectedTitle) {
        route.title = result.detectedTitle;
      }
      route.description ??= '';
    }
  }
}

async function persistRoutesIfChanged(
  routesFile: string,
  previousRaw: string,
  mergedRoutes: RouteCatalogEntry[],
  distDir: string
): Promise<void> {
  const nextRaw = `${JSON.stringify(mergedRoutes, null, 2)}\n`;
  if (nextRaw.trim() !== previousRaw.trim()) {
    await writeFile(routesFile, nextRaw, 'utf8');
  }
  const distRoutesFile = join(distDir, 'assets/routes.json');
  if (existsSync(join(distDir, 'assets'))) {
    await copyFile(routesFile, distRoutesFile);
  }
}

const currentFilePath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === currentFilePath) {
  runCli().catch(error => {
    console.error(error);
    process.exit(1);
  });
}

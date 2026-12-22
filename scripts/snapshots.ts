import type { Browser, BrowserContext, Page } from '@playwright/test';
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import sharp from 'sharp';

export interface CaptureTarget {
  capturePath: string;
  fileName: string;
}

export interface CaptureSuccess {
  ok: true;
  capturePath: string;
  fileName: string;
  largeImage: string;
  detectedTitle?: string;
}

export interface CaptureFailure {
  ok: false;
  capturePath: string;
  fileName: string;
  error: string;
}

export interface CaptureOptions {
  rootDir?: string;
  outputDir?: string;
  distDir?: string;
  mirrorDir?: string;
  baseUrl?: string;
}

interface OverlayAssets {
  portrait: { data: Buffer; info: sharp.OutputInfo };
  badge: Buffer;
}

interface StaticServerHandle {
  url: string;
  close: () => Promise<void>;
}

const viewportWidth = 1200;
const viewportHeight = 628;
const maxAttempts = 2;
const navigationTimeoutMs = 15_000;
const networkIdleCapMs = 4_000;
const paintSettleMs = 300;
const fallbackRoutePath = '/routeList';

const mimeTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp'
};

const badgeWidth = Math.round(170 * 0.75);
const badgeHeight = Math.round(34 * 0.75);
const bskyBadgeSvg = `<svg width="170" height="34">
  <path fill="#ffffff"
    d="M 4,0 170,0 166,34 0,34 Z"
    style="stroke-width:0.79246" />
  <path fill="#1185fe"
    d="m 12.777637,6.1542141 c 3.125439,2.312825 6.500913,7.1260009 7.626072,9.9388969 a 33.129659,33.129659 0 0 1 7.626072,-9.9388969 c 2.250316,-1.625229 5.875826,-3.000422 5.875826,1.125158 0,0.937632 -0.437561,7.1260019 -0.625088,8.1261419 -0.937632,3.375475 -4.563141,4.375616 -7.688581,3.875546 5.375756,0.937632 7.000985,4.12558 3.750528,7.376037 -5.625792,6.000844 -8.126143,-1.625228 -8.751231,-3.437983 l -0.187526,-0.437562 c 0,-0.250035 0,0 -0.250036,0.437562 -0.687596,1.875264 -3.125439,9.438827 -8.75123,3.437983 C 8.46453,23.40664 9.8397234,20.406218 15.215479,19.28106 12.09004,19.718622 8.46453,18.843498 7.589407,15.343005 7.3393718,14.405374 6.9018103,7.9669681 6.9018103,7.2793721 c 0,-4.12558 3.6255097,-3.000422 5.8758267,-1.125158 z"
    style="stroke-width:0.625088" />
  <text x="38" y="24" fill="#1185fe" font-size="23px">sanderelias.nl</text>
</svg>`;

/**
 * Checks whether Playwright's Chromium binary is installed locally so callers
 * can fail cleanly or skip browser capture in environments without browsers.
 */
export function hasPlaywrightChromium(): boolean {
  try {
    return existsSync(chromium.executablePath());
  } catch {
    return false;
  }
}

/**
 * Converts a route path (e.g. `/blog/about` or `/signalsNpipes`) into its
 * snapshot filename without extension.
 */
export function snapshotFileSlug(routePath: string): string {
  return routePath.replace(/^\/+/, '').replaceAll('/', '-');
}

/**
 * Captures 1200x628 composite social preview PNGs for the requested routes.
 * Launches headless Chromium lazily and keeps both the browser and ephemeral
 * static server under one cleanup block so launch errors never leak sockets.
 */
export async function captureSnapshots(
  targets: CaptureTarget[],
  options: CaptureOptions = {}
): Promise<{ captured: CaptureSuccess[]; failed: CaptureFailure[] }> {
  if (targets.length === 0) {
    return { captured: [], failed: [] };
  }

  const rootDir = options.rootDir ?? process.cwd();
  const outputDir = options.outputDir ?? join(rootDir, 'src/assets/snapshots');
  const distDir = options.distDir ?? join(rootDir, 'dist/samples/browser');
  const mirrorDir = options.mirrorDir;

  await mkdir(outputDir, { recursive: true });
  if (mirrorDir) {
    await mkdir(mirrorDir, { recursive: true });
  }

  const overlays = await loadOverlays(rootDir);
  const captured: CaptureSuccess[] = [];
  const failed: CaptureFailure[] = [];

  let ownedServer: StaticServerHandle | undefined;
  let browser: Browser | undefined;

  try {
    ownedServer = options.baseUrl
      ? undefined
      : await startStaticServer(distDir);
    const baseUrl = options.baseUrl ?? ownedServer!.url;
    browser = await chromium.launch({ headless: true });

    const context = await browser.newContext({
      viewport: { width: viewportWidth, height: viewportHeight },
      colorScheme: 'dark'
    });
    await blockUnreachableEndpoints(context);

    for (const target of targets) {
      const outcome = await captureWithRetries({
        context,
        baseUrl,
        target,
        overlays,
        outputDir,
        mirrorDir
      });
      if (outcome.ok) {
        captured.push(outcome);
      } else {
        failed.push(outcome);
      }
    }

    await context.close();
  } finally {
    await browser?.close();
    await ownedServer?.close();
  }

  return { captured, failed };
}

async function loadOverlays(rootDir: string): Promise<OverlayAssets> {
  const portrait = await sharp(join(rootDir, 'assets/overlay.png'))
    .resize({ height: 400 })
    .toBuffer({ resolveWithObject: true });

  const badge = await sharp(Buffer.from(bskyBadgeSvg, 'utf8'))
    .resize(badgeWidth, badgeHeight)
    .toBuffer();

  return { portrait, badge };
}

async function blockUnreachableEndpoints(
  context: BrowserContext
): Promise<void> {
  await context.route(
    url =>
      url.href.startsWith('https://track.eliasweb.nl/') ||
      url.href.startsWith('http://127.0.0.1:5984/') ||
      url.href.startsWith('http://localhost:5984/'),
    route => route.abort()
  );
}

interface CaptureRouteContext {
  context: BrowserContext;
  baseUrl: string;
  target: CaptureTarget;
  overlays: OverlayAssets;
  outputDir: string;
  mirrorDir?: string;
}

async function captureWithRetries(
  params: CaptureRouteContext
): Promise<CaptureSuccess | CaptureFailure> {
  const { target } = params;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await captureSingleRoute(params);
      return { ok: true, ...result };
    } catch (error) {
      lastError = error;
      console.warn(
        `Snapshot attempt ${attempt}/${maxAttempts} failed for ${target.capturePath}:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  return {
    ok: false,
    capturePath: target.capturePath,
    fileName: target.fileName,
    error: lastError instanceof Error ? lastError.message : String(lastError)
  };
}

async function captureSingleRoute({
  context,
  baseUrl,
  target,
  overlays,
  outputDir,
  mirrorDir
}: CaptureRouteContext): Promise<Omit<CaptureSuccess, 'ok'>> {
  const page = await context.newPage();
  page.setDefaultTimeout(navigationTimeoutMs);

  try {
    await page.goto(`${baseUrl}${target.capturePath}`, {
      waitUntil: 'domcontentloaded'
    });
    await waitForPageSettled(page);
    assertRouteDidNotFallback(page.url(), target.capturePath);

    const detectedTitle = await readFirstHeading(page);
    const screenshot = await page.screenshot({ animations: 'disabled' });
    const outputPath = join(outputDir, target.fileName);

    await sharp(screenshot)
      .composite([
        {
          input: overlays.portrait.data,
          top: viewportHeight - overlays.portrait.info.height,
          left: viewportWidth - overlays.portrait.info.width
        },
        {
          input: overlays.badge,
          top: viewportHeight - 29,
          left: viewportWidth - badgeWidth - 10
        }
      ])
      .png({ compressionLevel: 9 })
      .toFile(outputPath);

    if (mirrorDir) {
      await copyFile(outputPath, join(mirrorDir, target.fileName));
    }

    return {
      capturePath: target.capturePath,
      fileName: target.fileName,
      largeImage: `/assets/snapshots/${target.fileName}`,
      detectedTitle
    };
  } finally {
    await page.close();
  }
}

/**
 * Rejects stale/removed routes that fall through Angular's `**` wildcard to
 * `/routeList` so we never silently save a home-grid screenshot for a dead path.
 */
export function assertRouteDidNotFallback(
  finalUrl: string,
  requestedPath: string
): void {
  const actualPath = normalizePathname(new URL(finalUrl).pathname);
  const expectedPath = normalizePathname(requestedPath);

  if (expectedPath !== fallbackRoutePath && actualPath === fallbackRoutePath) {
    throw new Error(
      `Route ${requestedPath} unexpectedly redirected to ${fallbackRoutePath}`
    );
  }
}

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

async function waitForPageSettled(page: Page): Promise<void> {
  await page
    .waitForLoadState('networkidle', { timeout: networkIdleCapMs })
    .catch(() => undefined);

  await page
    .waitForSelector('h1, main, se-blogs, demo-root', { timeout: 5_000 })
    .catch(() => undefined);

  await page
    .waitForFunction(
      () => {
        const diagram = document.querySelector('mermaid-diagram');
        return !diagram || Boolean(diagram.querySelector('svg'));
      },
      { timeout: 6_000 }
    )
    .catch(() => undefined);

  await page
    .evaluate(() => document.fonts?.ready ?? Promise.resolve())
    .catch(() => undefined);

  await page.waitForTimeout(paintSettleMs);
}

async function readFirstHeading(page: Page): Promise<string | undefined> {
  const heading = await page
    .locator('h1')
    .first()
    .textContent({ timeout: 1_000 })
    .catch(() => '');
  return heading?.trim() || undefined;
}

/**
 * Starts a minimal static HTTP server for `distDir` on an ephemeral localhost
 * port, serving `index.csr.html` (or `404.html`) as SPA fallback for CSR routes.
 */
export async function startStaticServer(
  distDir: string
): Promise<StaticServerHandle> {
  const root = resolve(distDir);
  const fallbackFile = existsSync(join(root, 'index.csr.html'))
    ? join(root, 'index.csr.html')
    : join(root, '404.html');

  if (!existsSync(fallbackFile)) {
    throw new Error(
      `Cannot start snapshot server: built output not found at ${root}. Run 'pnpm build.samples' first or pass --url.`
    );
  }

  const server = createServer(async (req, res) => {
    const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const served = await tryServeStaticFile(root, cleanPath, res);
    if (served) {
      return;
    }

    try {
      const html = await readFile(fallbackFile);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise<void>((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => resolvePromise());
  });

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>(resolveClose => {
        server.close(() => resolveClose());
      })
  };
}

async function tryServeStaticFile(
  root: string,
  cleanPath: string,
  res: ServerResponse
): Promise<boolean> {
  const candidate = resolve(root, `.${cleanPath}`);
  if (!candidate.startsWith(root)) {
    return false;
  }

  try {
    let target = candidate;
    const stats = await stat(target);
    if (stats.isDirectory()) {
      target = join(target, 'index.html');
    }
    const content = await readFile(target);
    const contentType =
      mimeTypes[extname(target)] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': contentType });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

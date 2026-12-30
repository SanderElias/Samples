import type { ConsoleMessage, Page, Request, Response } from '@playwright/test';
import { expect, test } from '@playwright/test';

const baseUrl = process.env['PLAYWRIGHT_BASE_URL'] ?? 'http://localhost:4204';
const trackingOrigin = 'https://track.eliasweb.nl/track';

interface PageErrorCollector {
  errors: string[];
  dispose: () => void;
}

function attachErrorCollector(
  page: Page,
  allowed404Path?: string
): PageErrorCollector {
  const errors: string[] = [];

  const onConsole = (message: ConsoleMessage) => {
    if (message.type() === 'error') {
      if (allowed404Path && message.text().includes('404')) {
        return;
      }
      errors.push(`console.error: ${message.text()}`);
    }
  };

  const onPageError = (error: Error) => {
    errors.push(`pageerror: ${error.message}`);
  };

  const onRequestFailed = (request: Request) => {
    if (isIgnoredTrackingRequest(request.url())) {
      return;
    }
    const reason = request.failure()?.errorText ?? 'unknown';
    errors.push(`requestfailed: ${request.url()} (${reason})`);
  };

  const onResponse = (response: Response) => {
    if (isIgnoredTrackingRequest(response.url())) {
      return;
    }
    if (
      allowed404Path &&
      response.status() === 404 &&
      response.url() === `${baseUrl}${allowed404Path}`
    ) {
      return;
    }
    if (response.status() >= 400 && response.url().startsWith(baseUrl)) {
      errors.push(`http ${response.status()}: ${response.url()}`);
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  return {
    errors,
    dispose() {
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
      page.off('requestfailed', onRequestFailed);
      page.off('response', onResponse);
    }
  };
}

function isIgnoredTrackingRequest(url: string): boolean {
  return url === trackingOrigin || url.startsWith(`${trackingOrigin}?`);
}

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 2
  );
}

test.describe('Samples page smoke tests', () => {
  test('renders sample cards on the landing route and opens a sample', async ({
    page
  }) => {
    const collector = attachErrorCollector(page);
    try {
      await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
      await expect(page).toHaveURL(/\/routeList$/);

      const cards = page.locator('se-route-list section a');
      await expect(cards.first()).toBeVisible({ timeout: 10_000 });
      expect(await cards.count()).toBeGreaterThan(5);

      const menuToggle = page.locator('#menuToggle');
      await expect(menuToggle).toBeVisible();

      // Navigate into a lightweight self-contained sample to confirm routing works.
      await page.goto(`${baseUrl}/stepper`, { waitUntil: 'networkidle' });
      await expect(page.locator('demo-root')).toBeVisible();
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });
});

test.describe('Blog smoke tests', () => {
  test('renders blog welcome page and article navigation list', async ({
    page
  }) => {
    const collector = attachErrorCollector(page);
    try {
      await page.goto(`${baseUrl}/blog`, { waitUntil: 'networkidle' });

      await expect(page.locator('se-blogs header h1')).toHaveText(
        'Welcome to the blog'
      );
      await expect(page.locator('article.rich-text')).toContainText(
        'Welcome to my blog!'
      );

      const navLinks = page.locator('ul#blog-list li a');
      expect(await navLinks.count()).toBeGreaterThan(5);

      const avatar = page.locator('se-blog-author-card img.avatar');
      await expect(avatar).toBeVisible();
      expect(
        await avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)
      ).toBeGreaterThan(0);
      await expect(
        page.locator('se-blog-author-card .author-role')
      ).toContainText('Software Architect');

      expect(await hasHorizontalOverflow(page)).toBe(false);
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });

  test('renders published articles and navigates via sidebar links', async ({
    page
  }) => {
    const collector = attachErrorCollector(page);
    try {
      await page.goto(`${baseUrl}/blog/about`, { waitUntil: 'networkidle' });

      await expect(page.locator('se-blogs header h1')).toHaveText(
        "What's this all 'bout?"
      );
      await expect(page.locator('article.rich-text')).toContainText(
        'little corner of the web'
      );

      const externalLink = page
        .locator('article.rich-text a[href^="https://"]')
        .first();
      await expect(externalLink).toHaveAttribute('target', '_blank');
      await expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

      await page
        .locator('ul#blog-list a[href="/blog/dumb-and-dumber"]')
        .click();
      await expect(page).toHaveURL(/\/blog\/dumb-and-dumber$/);
      await expect(page.locator('se-blogs header h1')).toHaveText(
        'Dumb and dumber'
      );
      await expect(page.locator('article.rich-text')).toContainText(
        'smart and dumb components'
      );
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });

  test('shows the 404 heading and content for unknown blog slugs', async ({
    page
  }) => {
    const missingPath = '/blog/does-not-exist-smoke-check';
    const collector = attachErrorCollector(page, missingPath);
    try {
      await page.goto(`${baseUrl}${missingPath}`, {
        waitUntil: 'networkidle'
      });

      await expect(page.locator('se-blogs header h1')).toHaveText(
        'Page not found'
      );
      await expect(page.locator('article.rich-text')).toContainText(
        "can't find the page or article"
      );
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });

  test('renders Mermaid diagrams in articles', async ({ page }) => {
    const collector = attachErrorCollector(page);
    try {
      await page.goto(`${baseUrl}/blog/eplS4feKm5whjZmY`, {
        waitUntil: 'networkidle'
      });

      const diagramSvg = page.locator('mermaid-diagram svg').first();
      await expect(diagramSvg).toBeVisible({ timeout: 15_000 });
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });

  test('toggles the mobile article menu without horizontal overflow', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const collector = attachErrorCollector(page);
    try {
      await page.goto(`${baseUrl}/blog/about`, { waitUntil: 'networkidle' });

      const menuButton = page.locator('.blog-menu-btn');
      const blogList = page.locator('ul#blog-list');
      await expect(menuButton).toBeVisible();
      await expect(blogList).not.toBeVisible();

      await menuButton.click();
      await expect(blogList).toBeVisible();

      await menuButton.click();
      await expect(blogList).not.toBeVisible();

      expect(await hasHorizontalOverflow(page)).toBe(false);
      expect(collector.errors).toEqual([]);
    } finally {
      collector.dispose();
    }
  });
});

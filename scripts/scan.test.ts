import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { traverseRoutes } from './routeTraverse.ts';
import {
  collectCaptureTargets,
  mergeRouteCatalog,
  parseCliOptions
} from './scan.ts';
import { assertRouteDidNotFallback } from './snapshots.ts';

describe('traverseRoutes (AST route discovery)', () => {
  it('continues past redirect routes and discovers nested child routes', async () => {
    const routes = await traverseRoutes('./src/app/routes.ts');
    const byPath = new Map(routes.map(route => [route.path, route]));

    assert.ok(byPath.has('/blog'));
    assert.ok(byPath.has('/signalsNpipes'));
    assert.ok(byPath.has('/poll'));
    assert.equal(
      byPath.get('/ngAria/listbox')?.modulePath,
      '/src/app/ngAria/listbox'
    );
    assert.equal(
      byPath.get('/rvt/template')?.modulePath,
      '/src/app/rvt/template'
    );
    assert.equal(byPath.get('/mqtt/power')?.modulePath, '/src/app/mqtt');

    // Wildcards and parameterized routes must be excluded.
    assert.equal(
      routes.some(route => route.path.includes(':')),
      false
    );
    assert.equal(
      routes.some(route => route.path.includes('*')),
      false
    );
  });
});

describe('mergeRouteCatalog and collectCaptureTargets', () => {
  it('shares one canonical slug image between published article ID and slug routes', async () => {
    const tempSrc = await mkdtemp(join(tmpdir(), 'samples-scan-test-'));
    try {
      const { routes, staleImages } = mergeRouteCatalog({
        traversedRoutes: [{ path: '/stepper', modulePath: '/src/app/stepper' }],
        articles: [
          {
            id: 'abc123',
            name: 'about',
            title: 'About Updated',
            description: 'About description',
            published: true
          },
          {
            id: 'draft99',
            name: 'wip',
            title: 'Draft post',
            description: '',
            published: false
          }
        ],
        existingRoutes: [
          {
            path: '/blog/about',
            modulePath: '/articles/about.md',
            gitFolder:
              'https://github.com/SanderElias/Samples/tree/main/articles/',
            title: 'About Old',
            largeImage: '/assets/snapshots/blog-about.png',
            description: ''
          }
        ]
      });

      const byPath = new Map(routes.map(route => [route.path, route]));
      assert.equal(
        byPath.get('/blog/abc123')?.largeImage,
        '/assets/snapshots/blog-about.png'
      );
      assert.equal(
        byPath.get('/blog/about')?.largeImage,
        '/assets/snapshots/blog-about.png'
      );
      assert.equal(
        byPath.get('/blog/abc123')?.modulePath,
        '/articles/about.md'
      );
      assert.equal(
        byPath.get('/blog/draft99')?.largeImage,
        '/assets/snapshots/blog-draft99.png'
      );
      assert.equal(byPath.has('/blog/wip'), false);
      assert.ok(staleImages.has('/assets/snapshots/blog-about.png'));

      const targets = await collectCaptureTargets(routes, {
        srcDir: tempSrc,
        staleImages
      });

      const aboutTargets = targets.filter(
        target => target.fileName === 'blog-about.png'
      );
      assert.equal(aboutTargets.length, 1);
      assert.equal(aboutTargets[0].capturePath, '/blog/about');
      assert.equal(aboutTargets[0].routes.length, 2);
    } finally {
      await rm(tempSrc, { recursive: true, force: true });
    }
  });

  it('skips routes whose snapshot PNG already exists on disk', async () => {
    const tempSrc = await mkdtemp(join(tmpdir(), 'samples-scan-test-'));
    try {
      const snapshotDir = join(tempSrc, 'assets/snapshots');
      await mkdir(snapshotDir, { recursive: true });
      await writeFile(join(snapshotDir, 'stepper.png'), 'png');

      const targets = await collectCaptureTargets(
        [
          {
            path: '/stepper',
            modulePath: '/src/app/stepper',
            gitFolder: '',
            title: 'Stepper',
            description: '',
            largeImage: '/assets/snapshots/stepper.png'
          },
          {
            path: '/poll',
            modulePath: '/src/app/poll-sample',
            gitFolder: '',
            title: 'Poll',
            description: '',
            largeImage: '/assets/snapshots/poll.png'
          }
        ],
        { srcDir: tempSrc }
      );

      assert.deepEqual(
        targets.map(target => target.capturePath),
        ['/poll']
      );
    } finally {
      await rm(tempSrc, { recursive: true, force: true });
    }
  });
});

describe('assertRouteDidNotFallback', () => {
  it('throws when a non-routeList path redirects to /routeList', () => {
    assert.throws(
      () =>
        assertRouteDidNotFallback(
          'http://127.0.0.1:4205/routeList',
          '/removed-demo'
        ),
      /unexpectedly redirected to \/routeList/
    );
  });

  it('allows /routeList itself and sub-route redirects', () => {
    assert.doesNotThrow(() =>
      assertRouteDidNotFallback('http://127.0.0.1:4205/routeList', '/routeList')
    );
    assert.doesNotThrow(() =>
      assertRouteDidNotFallback(
        'http://127.0.0.1:4205/testOb/testob',
        '/testOb'
      )
    );
  });
});

describe('parseCliOptions', () => {
  it('parses flags even when pnpm forwards a leading -- separator', () => {
    const parsed = parseCliOptions([
      '--',
      '--force',
      '--only',
      '/blog',
      '--url',
      'http://localhost:4204'
    ]);

    assert.equal(parsed.force, true);
    assert.equal(parsed.onlyPrefix, '/blog');
    assert.equal(parsed.baseUrl, 'http://localhost:4204');
  });
});

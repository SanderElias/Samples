import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Article } from '../blogs/article.interface';
import type { Id } from '../in-mem-sample/in-mem.model';

import type { RouteInfo } from './RouteInfo';
import { updateRouteInfo } from './update-meta-data';

describe('updateRouteInfo', () => {
  let meta: Meta;
  let title: Title;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
    doc = TestBed.inject(DOCUMENT);
    doc.querySelector('link[rel="canonical"]')?.remove();
  });

  it('sets name and property tags with 1200x628 OG dimensions and canonical slug for published articles', () => {
    const routeInfo: RouteInfo = {
      path: '/blog/w2jw3vjIgFcpjrmo',
      modulePath: '/articles/about.md',
      gitFolder: 'https://github.com/SanderElias/Samples/tree/main/articles/',
      title: "What's this all 'bout?",
      largeImage: '/assets/snapshots/blog-about.png',
      description: ''
    };
    const article: Article = {
      id: 'w2jw3vjIgFcpjrmo' as Id,
      name: 'about',
      title: "What's this all 'bout?",
      description: 'A quick hello and where to find me.',
      tags: ['meta'],
      published: true,
      dateAdded: '2025-12-19T05:57:13.532Z',
      datePublished: '2025-12-20T05:57:13.532Z'
    };

    updateRouteInfo(meta, title, doc)(routeInfo, article);

    expect(title.getTitle()).toBe("What's this all 'bout?");
    expect(meta.getTag('name="description"')?.content).toBe(
      'A quick hello and where to find me.'
    );
    expect(meta.getTag('name="twitter:card"')?.content).toBe(
      'summary_large_image'
    );
    expect(meta.getTag('name="twitter:title"')).toBeNull();
    expect(meta.getTag('name="twitter:description"')).toBeNull();
    expect(meta.getTag('name="twitter:image"')).toBeNull();
    expect(meta.getTag('name="twitter:url"')).toBeNull();
    expect(meta.getTag('property="og:site_name"')?.content).toBe(
      'Sander Elias — Samples & Blog'
    );
    expect(meta.getTag('property="og:title"')?.content).toBe(
      "What's this all 'bout?"
    );
    expect(meta.getTag('property="og:description"')?.content).toBe(
      'A quick hello and where to find me.'
    );
    expect(meta.getTag('property="og:image:alt"')?.content).toBe(
      `Preview of "What's this all 'bout?" by Sander Elias`
    );
    expect(meta.getTag('property="og:image:width"')?.content).toBe('1200');
    expect(meta.getTag('property="og:image:height"')?.content).toBe('628');
    expect(meta.getTag('property="og:url"')?.content).toBe(
      'https://samples.selias.dev/blog/about'
    );
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href')
    ).toBe('https://samples.selias.dev/blog/about');
    expect(meta.getTag('property="article:published_time"')?.content).toBe(
      '2025-12-20T05:57:13.532Z'
    );
    expect(meta.getTag('name="robots"')).toBeNull();
  });

  it('marks unpublished draft articles as noindex, nofollow', () => {
    const routeInfo: RouteInfo = {
      path: '/blog/eplS4feKm5whjZmY',
      modulePath: '/articles/todo.md',
      gitFolder: 'https://github.com/SanderElias/Samples/tree/main/articles/',
      title: 'List of things still to do',
      largeImage: '/assets/snapshots/blog-eplS4feKm5whjZmY.png',
      description: ''
    };
    const draft: Article = {
      id: 'eplS4feKm5whjZmY' as Id,
      name: 'todo',
      title: 'List of things still to do',
      description: 'Public roadmap.',
      tags: [],
      published: false,
      dateAdded: '2026-01-02T08:36:42.818Z'
    };

    updateRouteInfo(meta, title, doc)(routeInfo, draft);

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(meta.getTag('property="article:published_time"')).toBeNull();
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href')
    ).toBe('https://samples.selias.dev/blog/eplS4feKm5whjZmY');
  });
});

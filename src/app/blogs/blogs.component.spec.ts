import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Id } from '../in-mem-sample/in-mem.model';

import type { Article } from './article.interface';
import { BlogsComponent } from './blogs.component';

const sampleArticles: Article[] = [
  {
    id: 'w2jw3vjIgFcpjrmo' as Id,
    name: 'about',
    title: "What's this all 'bout?",
    description: 'About page',
    tags: [],
    published: true,
    dateAdded: '2025-12-19T05:57:13.532Z',
    datePublished: '2025-12-20T05:57:13.532Z'
  },
  {
    id: '08rN1GwZy1vkxhmC' as Id,
    name: 'dumb-and-dumber',
    title: 'Dumb and dumber',
    description: 'Smart/dumb components',
    tags: [],
    published: true,
    dateAdded: '2026-12-20T14:55:00.000Z'
  }
];

describe('BlogsComponent', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', (input: RequestInfo) => {
      const url = typeof input === 'string' ? input : String(input);
      if (url.endsWith('/assets/articles/articleList.json')) {
        return Promise.resolve(
          new Response(JSON.stringify(sampleArticles), { status: 200 })
        );
      }
      if (url.endsWith('.md')) {
        return Promise.resolve(
          new Response('# Loaded article\n\nBody text.', { status: 200 })
        );
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter(
          [
            { path: 'blog', component: BlogsComponent },
            { path: 'blog/:id', component: BlogsComponent },
            { path: '**', data: { notFound: true }, component: BlogsComponent }
          ],
          withComponentInputBinding()
        )
      ]
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('updates heading and article URL when navigating between blog slugs', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/blog/about',
      BlogsComponent
    );
    await harness.fixture.whenStable();

    expect(component.$heading()).toBe("What's this all 'bout?");
    expect(component.$articleUrl()).toBe('/assets/articles/about.md');
    expect(component.$formattedDate()).toBe('Dec 20, 2025');
    expect(component.$adjacentArticles()).toEqual({
      next: sampleArticles[1],
      previous: undefined
    });

    await harness.navigateByUrl('/blog/dumb-and-dumber', BlogsComponent);
    await harness.fixture.whenStable();

    expect(component.$heading()).toBe('Dumb and dumber');
    expect(component.$articleUrl()).toBe('/assets/articles/dumb-and-dumber.md');
    expect(component.$adjacentArticles()).toEqual({
      next: undefined,
      previous: sampleArticles[0]
    });
  });

  it('shows Page not found heading for unknown slugs once catalog loads', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/blog/missing-slug',
      BlogsComponent
    );
    await harness.fixture.whenStable();

    expect(component.$heading()).toBe('Page not found');
    expect(component.$articleUrl()).toBe('/assets/articles/404.md');
    expect(component.$formattedDate()).toBeUndefined();
    expect(component.$adjacentArticles()).toEqual({});
  });

  it('renders the 404 article on unmatched wildcard routes without article metadata', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/completely-unknown-path',
      BlogsComponent
    );
    await harness.fixture.whenStable();

    expect(component.$isNotFound()).toBe(true);
    expect(component.$isRealArticle()).toBe(false);
    expect(component.$heading()).toBe('Page not found');
    expect(component.$articleUrl()).toBe('/assets/articles/404.md');
    expect(component.$formattedDate()).toBeUndefined();
    expect(component.$adjacentArticles()).toEqual({});
  });
});

import { HttpClient, httpResource } from '@angular/common/http';
import { computed, effect, inject, Injectable } from '@angular/core';
import { Deferred } from '@se-ng/signal-utils';
import { catchError, firstValueFrom, map, of } from 'rxjs';

import type { Article } from './article.interface';

const articleListUrl = '/assets/articles/articleList.json';

/**
 * Provides the blog article catalog for both client views and server-side
 * prerender route discovery.
 */
@Injectable({ providedIn: 'root' })
export class Bloglist {
  #http = inject(HttpClient);
  #blogListResource = httpResource<Article[]>(() => articleListUrl);
  #idListPromise?: Promise<{ id: string }[]>;

  // Kept alongside the signal API for Promise-based consumers (e.g. route meta).
  bloglist = new Deferred<Article[]>();

  hasLoaded = computed(() => this.#blogListResource.hasValue());

  getBlogs = computed(() => this.#blogListResource.value() ?? []);

  constructor() {
    effect(() => {
      const articles = this.#blogListResource.value();
      if (articles) {
        this.bloglist.resolve(articles);
      }
    });
  }

  /** Refetches `articleList.json` so SPA views reflect local metadata edits. */
  reload(): void {
    this.#blogListResource.reload();
  }

  getBlogById(id: string | undefined): Article | undefined {
    if (!id) {
      return undefined;
    }
    const list = this.getBlogs();
    return list.find(
      blog => blog.id === id || (blog.published && blog.name === id)
    );
  }

  /**
   * Resolves all prerenderable route params (`id` for every article plus `name`
   * for published articles). Loaded lazily so browser sessions don't issue a
   * duplicate HTTP request.
   */
  idList = (): Promise<{ id: string }[]> => {
    this.#idListPromise ??= firstValueFrom(
      this.#http.get<Article[]>(articleListUrl).pipe(
        // Keep the build resilient if articleList.json is missing or malformed.
        catchError(() => of([])),
        map(toPrerenderParams)
      )
    );
    return this.#idListPromise;
  };
}

function toPrerenderParams(blogs: Article[]): { id: string }[] {
  const params: { id: string }[] = [];
  for (const blog of blogs) {
    params.push({ id: blog.id });
    if (blog.published) {
      params.push({ id: blog.name });
    }
  }
  return params;
}

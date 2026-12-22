import {
  HttpClient,
  HttpErrorResponse,
  httpResource
} from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { Article } from '../article.interface';
import { compareArticlesByDate } from '../article-date';
import { Bloglist } from '../bloglist';

export interface ArticleMetaPatch {
  description: string;
  tags: string[];
  publish?: boolean;
}

const articlesEndpoint = '/api/blog-meta/articles';

/**
 * Component-scoped store for the local blog metadata editor.
 * Fetches the catalog reactively via `httpResource` and executes one-off
 * metadata PATCH mutations as Promises via `HttpClient`.
 */
@Injectable()
export class BlogMetaStore {
  #http = inject(HttpClient);
  #blogList = inject(Bloglist);

  #status = signal('');
  #error = signal('');

  readonly status = this.#status.asReadonly();
  readonly error = this.#error.asReadonly();

  readonly articles = httpResource<Article[]>(() => articlesEndpoint);

  readonly $articles = computed(() =>
    this.articles.hasValue()
      ? [...this.articles.value()].sort(compareArticlesByDate)
      : []
  );

  readonly $loadError = computed(() => {
    const error = this.articles.error();
    return error
      ? describeHttpError(error, 'Unable to load blog metadata.')
      : '';
  });

  /**
   * Finds an article by immutable `id` or slug `name`.
   * Defaults to the newest article only when no route parameter is present;
   * returns `undefined` for explicit unmatched IDs/slugs so Save/Publish can
   * never mutate a different article than the one in the URL.
   */
  findArticle(idOrSlug: string | undefined): Article | undefined {
    const list = this.$articles();
    if (!idOrSlug) {
      return list[0];
    }
    return list.find(
      article => article.id === idOrSlug || article.name === idOrSlug
    );
  }

  clearMessages(): void {
    this.#status.set('');
    this.#error.set('');
  }

  /**
   * Persists metadata changes for `articleId` to `articles/articleList.json`
   * through the local dev-proxy API and refreshes the shared `Bloglist` cache.
   */
  async save(
    articleId: string,
    patch: ArticleMetaPatch
  ): Promise<Article | undefined> {
    this.clearMessages();
    try {
      const updated = await firstValueFrom(
        this.#http.patch<Article>(`${articlesEndpoint}/${articleId}`, patch)
      );
      this.articles.set(
        this.$articles().map(current =>
          current.id === updated.id ? updated : current
        )
      );
      this.#blogList.reload();
      this.#status.set(
        patch.publish
          ? `Published “${updated.title}”.`
          : `Saved “${updated.title}”.`
      );
      return updated;
    } catch (error) {
      this.#error.set(describeHttpError(error, 'Unable to save metadata.'));
      return undefined;
    }
  }
}

/**
 * Turns `HttpErrorResponse` (including unreachable dev-proxy 502/504 HTML
 * responses) and standard `Error` instances into clean user-facing text.
 */
export function describeHttpError(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error;
    if (
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
    ) {
      return body.error;
    }
    if (error.status === 0 || error.status === 502 || error.status === 504) {
      return `Local blog metadata server is not reachable (HTTP ${error.status}). Start the app with pnpm start.`;
    }
    return `Request failed with status ${error.status}.`;
  }
  return error instanceof Error ? error.message : fallback;
}

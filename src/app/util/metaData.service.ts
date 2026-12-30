import { HttpClient } from '@angular/common/http';
import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { combineLatest, filter, map, type Observable, of } from 'rxjs';

import type { Article } from '../blogs/article.interface';
import { isGuardsCheckEnd } from '../show-source/show-source.component';

import type { RouteInfo } from './RouteInfo';
import { updateRouteInfo } from './update-meta-data';

const defaultBlogImage = '/assets/snapshots/blog.png';
const articlesGitFolder =
  'https://github.com/SanderElias/Samples/tree/main/articles/';

export abstract class MetaData {
  abstract currentRouteInfo$: Observable<
    | {
        url: string;
        routeInfo: RouteInfo | undefined;
        article: Article | undefined;
      }
    | undefined
  >;
}

export function injectMetaData() {
  return inject(MetaData);
}

/**
 * Client-side no-op implementation because prerendered HTML already contains
 * the route metadata.
 */
@Injectable()
export class ClientMetaData implements MetaData {
  currentRouteInfo$ = of(undefined);
}

/**
 * Server-side MetaData service that populates `<head>` metadata for every
 * prerendered route, including blog posts not yet snapshotted in `routes.json`.
 */
@Injectable()
export class ServerMetaData implements MetaData {
  #http = inject(HttpClient);
  #router = inject(Router);
  #doc = inject(DOCUMENT);
  #routeData$ = this.#http.get<RouteInfo[]>('/assets/routes.json');
  #blogList$ = this.#http.get<Article[]>('/assets/articles/articleList.json');
  #currentUrl$ = this.#router.events.pipe(
    filter(isGuardsCheckEnd),
    map(ev => normalizePath(ev.urlAfterRedirects || ev.url))
  );

  currentRouteInfo$ = combineLatest([
    this.#routeData$,
    this.#blogList$,
    this.#currentUrl$
  ]).pipe(
    map(([routesData, blogList, url]) =>
      resolveRouteMetadata(routesData, blogList, url)
    )
  );

  #updateMetaTags = updateRouteInfo(inject(Meta), inject(Title), this.#doc);

  constructor() {
    this.currentRouteInfo$.subscribe(info => {
      if (info?.routeInfo) {
        this.#updateMetaTags(info.routeInfo, info.article);
      }
    });
  }
}

function normalizePath(rawUrl: string): string {
  const withoutQuery = rawUrl.split(/[?#]/)[0] || '/';
  if (withoutQuery.length > 1 && withoutQuery.endsWith('/')) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery;
}

function resolveRouteMetadata(
  routesData: RouteInfo[],
  blogList: Article[],
  url: string
) {
  if (!routesData || !url) {
    return undefined;
  }

  const article = findArticleForUrl(blogList, url);
  const routeInfo =
    routesData.find(route => route.path === url) ??
    buildFallbackBlogRouteInfo(url, article);

  if (!routeInfo) {
    console.warn(`No routeInfo found for url ${url}`);
  }

  return { url, routeInfo, article };
}

function findArticleForUrl(
  blogList: Article[],
  url: string
): Article | undefined {
  if (!url.startsWith('/blog/')) {
    return undefined;
  }
  const blogId = url.slice('/blog/'.length).split('/')[0];
  return blogList.find(item => item.id === blogId || item.name === blogId);
}

function buildFallbackBlogRouteInfo(
  url: string,
  article?: Article
): RouteInfo | undefined {
  if (!article) {
    return undefined;
  }
  return {
    path: url,
    modulePath: `/articles/${article.name}.md`,
    gitFolder: articlesGitFolder,
    title: article.title,
    largeImage: defaultBlogImage,
    description: article.description
  };
}

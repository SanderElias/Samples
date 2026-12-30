import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { compareArticlesByDate } from '../blogs/article-date';
import { Bloglist } from '../blogs/bloglist';

const defaultBlogImage = '/assets/snapshots/blog.png';

@Component({
  selector: 'se-route-list',
  imports: [RouterLink],
  template: `
    <section class="featured">
      <a routerLink="/blog">
        <img [src]="blogImage" alt="Read my blog" />
        <div class="card-body">
          <h2>Read my blog</h2>
          <p>Articles and notes on Angular, CSS, and the web platform.</p>
        </div>
      </a>
    </section>
    @for (blog of $blogs(); track blog.path) {
      <section>
        <a [routerLink]="blog.path">
          <img [src]="blog.largeImage" [alt]="blog.title" loading="lazy" />
          <div class="card-body">
            <h2>{{ blog.title }}</h2>
            @if (blog.description) {
              <p>{{ blog.description }}</p>
            }
          </div>
        </a>
      </section>
    }
    @for (item of $routes(); track item.path) {
      <section>
        <a [routerLink]="item.path">
          <img [src]="item.largeImage" [alt]="item.title" loading="lazy" />
          <div class="card-body">
            <h2>{{ item.title }}</h2>
            @if (item.description) {
              <p>{{ item.description }}</p>
            }
          </div>
        </a>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./route-list.component.css']
})
export class RouteListComponent {
  #bloglist = inject(Bloglist);
  readonly blogImage = defaultBlogImage;

  routesRes = httpResource<RouteData[]>(() => '/assets/routes.json', {
    defaultValue: [] as RouteData[]
  });

  #routeImageByPath = computed(() => {
    const map = new Map<string, string>();
    for (const route of this.routesRes.value()) {
      if (route?.path && route.largeImage) {
        map.set(route.path, route.largeImage);
      }
    }
    return map;
  });

  $blogs = computed(() => {
    const images = this.#routeImageByPath();
    return this.#bloglist
      .getBlogs()
      .filter(blog => blog.published)
      .sort(compareArticlesByDate)
      .map(blog => {
        const path = `/blog/${blog.name}`;
        return {
          path,
          title: blog.title,
          description: blog.description,
          largeImage:
            images.get(path) ??
            images.get(`/blog/${blog.id}`) ??
            defaultBlogImage
        };
      });
  });

  $routes = computed(() => {
    if (!this.routesRes.hasValue()) return [];
    return this.routesRes
      .value()
      .filter(
        route =>
          route != undefined &&
          !route.path.startsWith('/blog') &&
          route.path !== '/routeList'
      )
      .sort((a, b) => a.title.localeCompare(b.title));
  });
}

export interface RouteData {
  path: string;
  modulePath: string;
  gitFolder: string;
  title: string;
  largeImage: string;
  description: string;
}

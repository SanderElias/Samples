import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  inject,
  isDevMode
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { compareArticlesByDate } from '../article-date';
import { Bloglist } from '../bloglist';

@Component({
  selector: 'ul#blog-list',
  imports: [RouterLink, RouterLinkActive],
  template: `
    @for (article of $articles(); track article.id) {
      <li>
        @if (!article.published) {
          <svg role="img" aria-label="Draft">
            <use href="#icon-pencil"></use>
          </svg>
        }
        <a
          (click)="onArticleClick()"
          [routerLink]="[
            '/blog',
            article.published ? article.name : article.id
          ]"
          routerLinkActive="active"
          ariaCurrentWhenActive="page"
          [title]="article.description"
          >{{ article.title }}</a
        >
      </li>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './blog-list.component.css'
})
export class BlogListComponent {
  #blogList = inject(Bloglist);
  #doc = inject(DOCUMENT);

  $articles = computed(() => {
    const showDrafts = isDevMode();
    return this.#blogList
      .getBlogs()
      .filter(article => article.published || showDrafts)
      .sort(compareArticlesByDate);
  });

  // Prerendered routes run under `@defer (hydrate never)` and reset the
  // CSS-only drawer on full-page navigation; this handles CSR/dev navigation.
  onArticleClick() {
    const toggle = this.#doc?.getElementById?.(
      'blog-menu-toggle'
    ) as HTMLInputElement | null;
    if (toggle) {
      toggle.checked = false;
    }
  }
}

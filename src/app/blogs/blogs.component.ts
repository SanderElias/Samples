import { HttpClient } from '@angular/common/http';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  ViewEncapsulation
} from '@angular/core';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';

import { BlogListComponent } from './blog-list/blog-list.component';
import { Bloglist } from './bloglist';

const defaultArticleId = 'xYj937jtgycHjWm1';

@Component({
  selector: 'se-blogs',
  imports: [BlogListComponent],
  template: `
    @defer (hydrate never) {
      <input
        id="blog-menu-toggle"
        type="checkbox"
        aria-label="Toggle article menu"
      />
      <label
        for="blog-menu-toggle"
        class="blog-menu-btn"
        title="Toggle article menu"
      >
        <span class="sr-only menu-open-text">Open article menu</span>
        <span class="sr-only menu-close-text">Close article menu</span>
        <svg
          class="menu-icon"
          aria-hidden="true"
          focusable="false"
          width="24"
          height="24"
          viewBox="0 0 24 24"
        >
          <use href="#icon-menu"></use>
        </svg>
        <svg
          class="close-icon"
          aria-hidden="true"
          focusable="false"
          width="24"
          height="24"
          viewBox="0 0 24 24"
        >
          <use href="#icon-close"></use>
        </svg>
      </label>
      <header>
        <h1>{{ $heading() }}</h1>
      </header>
      <main tabindex="0" aria-label="Blog article content">
        <article class="rich-text" [innerHTML]="articleHtml.value()"></article>
      </main>
      <ul id="blog-list"></ul>
    }
  `,
  styleUrl: './blogs.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None
})
export class BlogsComponent {
  #san = inject(DomSanitizer);
  #http = inject(HttpClient);
  #title = inject(Title);
  #el = inject<ElementRef<HTMLElement>>(ElementRef);
  blogList = inject(Bloglist);
  id = input<string>();

  // During hydration of a prerendered page the initial article DOM is already
  // populated, so skip redundant parsing only for that initial route while
  // still allowing subsequent route-parameter changes to load new Markdown.
  #hasPrerenderedArticle = Boolean(
    this.#el.nativeElement.querySelector('article.rich-text')?.innerHTML.trim()
  );

  #skipInitialLoad = linkedSignal<string | undefined, boolean>({
    source: () => this.id(),
    computation: (_id, previous) =>
      previous === undefined ? this.#hasPrerenderedArticle : false
  });

  $article = computed(() =>
    this.blogList.getBlogById(this.id() ?? defaultArticleId)
  );

  $heading = computed(() => {
    if (!this.id()) {
      return 'Welcome to the blog';
    }
    const article = this.$article();
    if (article) {
      return article.title;
    }
    return this.blogList.hasLoaded() ? 'Article not found.' : '';
  });

  $articleUrl = computed(() => {
    if (this.#skipInitialLoad() || !this.blogList.hasLoaded()) {
      return undefined;
    }
    const article = this.$article();
    return article
      ? `/assets/articles/${article.name}.md`
      : '/assets/articles/404.md';
  });

  articleHtml = resource({
    params: () => this.$articleUrl(),
    loader: async ({ params }) => {
      const content = await firstValueFrom(
        this.#http.get(params, { responseType: 'text' })
      );
      if (!content) {
        return 'blog not found';
      }
      const { parser } = await import('./parser');
      const html = await parser(content);
      const pageTitle = this.$heading() || extractMarkdownHeading(content);
      if (pageTitle) {
        this.#title.setTitle(pageTitle);
      }
      return this.#san.bypassSecurityTrustHtml(html);
    }
  });

  constructor() {
    afterRenderEffect(() => {
      // Track CSR article updates while also checking prerendered DOM once.
      this.articleHtml.value();
      if (this.#el.nativeElement.querySelector('mermaid-diagram')) {
        void import('./mermaid').then(module =>
          module.registerMermaidElement()
        );
      }
    });
  }
}

function extractMarkdownHeading(markdown: string): string | undefined {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : undefined;
}

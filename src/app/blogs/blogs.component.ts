import { HttpClient } from '@angular/common/http';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  ViewEncapsulation
} from '@angular/core';
import type { SafeHtml } from '@angular/platform-browser';
import { DomSanitizer, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { BlogAuthorCard } from './blog-author-card/blog-author-card.component';
import { BlogAuthorFooter } from './blog-author-footer/blog-author-footer.component';
import { BlogListComponent } from './blog-list/blog-list.component';
import type { Article } from './article.interface';
import { Bloglist } from './bloglist';

const defaultArticleId = 'xYj937jtgycHjWm1';
const wordsPerMinute = 220;

interface AdjacentArticles {
  previous?: Article;
  next?: Article;
}

interface ParsedArticle {
  html: SafeHtml | string;
  readingTimeMinutes?: number;
  markdownHeading?: string;
}

@Component({
  selector: 'se-blogs',
  imports: [BlogAuthorCard, BlogAuthorFooter, BlogListComponent, RouterLink],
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
      <label
        for="blog-menu-toggle"
        class="blog-menu-backdrop"
        aria-hidden="true"
      ></label>

      <header>
        <h1>{{ $heading() }}</h1>
        @if ($isRealArticle()) {
          <p class="article-meta">
            <a class="meta-author" routerLink="/blog/about">Sander Elias</a>
            @if ($formattedDate(); as publishedDate) {
              <span aria-hidden="true">·</span>
              <time [attr.datetime]="$article()?.dateAdded">{{
                publishedDate
              }}</time>
            }
            @if ($readingTimeMinutes(); as minutes) {
              <span aria-hidden="true">·</span>
              <span>{{ minutes }} min read</span>
            }
          </p>
        }
      </header>

      <main tabindex="0" aria-label="Blog article content">
        <article class="rich-text" [innerHTML]="$articleHtml()"></article>
        <se-blog-author-footer
          [previousArticle]="$adjacentArticles().previous"
          [nextArticle]="$adjacentArticles().next"
        />
      </main>

      <aside class="blog-sidebar" aria-label="Author and articles">
        <se-blog-author-card />
        <nav class="article-nav" aria-label="Blog articles">
          <h2 class="article-nav-heading">Articles</h2>
          <ul id="blog-list"></ul>
        </nav>
      </aside>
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

  $isRealArticle = computed(() => Boolean(this.id() && this.$article()));

  $formattedDate = computed(() => {
    const article = this.$article();
    return this.$isRealArticle() && article
      ? formatArticleDate(article.dateAdded)
      : undefined;
  });

  $adjacentArticles = computed<AdjacentArticles>(() => {
    const current = this.$article();
    if (!this.$isRealArticle() || !current?.published) {
      return {};
    }
    const published = this.blogList
      .getBlogs()
      .filter(article => article.published)
      .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
    const index = published.findIndex(article => article.id === current.id);
    if (index === -1) {
      return {};
    }
    return {
      next: index > 0 ? published[index - 1] : undefined,
      previous: index < published.length - 1 ? published[index + 1] : undefined
    };
  });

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

  articleContent = resource<ParsedArticle | undefined, string | undefined>({
    params: () => this.$articleUrl(),
    loader: async ({ params, abortSignal }) => {
      const content = await firstValueFrom(
        this.#http.get(params, { responseType: 'text' })
      );
      if (abortSignal.aborted) {
        return undefined;
      }
      if (!content) {
        return { html: 'blog not found' };
      }
      const { parser } = await import('./parser');
      const html = await parser(content);
      if (abortSignal.aborted) {
        return undefined;
      }
      return {
        html: this.#san.bypassSecurityTrustHtml(html),
        readingTimeMinutes: estimateReadingMinutes(content),
        markdownHeading: extractMarkdownHeading(content)
      };
    }
  });

  $articleHtml = computed(() => this.articleContent.value()?.html);

  $readingTimeMinutes = computed(() =>
    this.$isRealArticle()
      ? this.articleContent.value()?.readingTimeMinutes
      : undefined
  );

  constructor() {
    effect(() => {
      const pageTitle =
        this.$heading() || this.articleContent.value()?.markdownHeading;
      if (pageTitle) {
        this.#title.setTitle(pageTitle);
      }
    });

    afterRenderEffect(() => {
      // Track CSR article updates while also checking prerendered DOM once.
      this.$articleHtml();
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

function formatArticleDate(isoDate: string): string | undefined {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC'
  }).format(parsed);
}

function estimateReadingMinutes(markdown: string): number {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()]/g, ' ');
  const words = plainText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / wordsPerMinute));
}

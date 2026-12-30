import { httpResource } from '@angular/common/http';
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

import { BlogAuthorCard } from './blog-author-card/blog-author-card.component';
import { BlogAuthorFooter } from './blog-author-footer/blog-author-footer.component';
import { BlogListComponent } from './blog-list/blog-list.component';
import type { Article } from './article.interface';
import {
  articleDisplayDate,
  compareArticlesByDate,
  formatArticleDate
} from './article-date';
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
  templateUrl: './blogs.component.html',
  styleUrls: ['./blog-themes.css', './blogs.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Markdown HTML is injected via [innerHTML] and does not receive Angular's
  // emulated _ngcontent scoping attributes; all rules in blogs.component.css
  // are manually scoped under `se-blogs` instead.
  encapsulation: ViewEncapsulation.None
})
export class BlogsComponent {
  #san = inject(DomSanitizer);
  #title = inject(Title);
  #el = inject<ElementRef<HTMLElement>>(ElementRef);
  blogList = inject(Bloglist);
  id = input<string>();
  notFound = input(false);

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
    this.notFound()
      ? undefined
      : this.blogList.getBlogById(this.id() ?? defaultArticleId)
  );

  $isNotFound = computed(() => {
    if (this.notFound()) {
      return true;
    }
    const article = this.$article();
    if (article?.name === '404') {
      return true;
    }
    return Boolean(this.id() && this.blogList.hasLoaded() && !article);
  });

  $isRealArticle = computed(() => {
    const article = this.$article();
    return Boolean(this.id() && article && article.name !== '404');
  });

  $articleDate = computed(() => {
    const article = this.$article();
    return this.$isRealArticle() && article
      ? articleDisplayDate(article)
      : undefined;
  });

  $formattedDate = computed(() => {
    const isoDate = this.$articleDate();
    return isoDate ? formatArticleDate(isoDate) : undefined;
  });

  $adjacentArticles = computed<AdjacentArticles>(() => {
    const current = this.$article();
    if (!this.$isRealArticle() || !current?.published) {
      return {};
    }
    const published = this.blogList
      .getBlogs()
      .filter(article => article.published)
      .sort(compareArticlesByDate);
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
    if (this.$isNotFound()) {
      const notFoundArticle = this.blogList
        .getBlogs()
        .find(article => article.name === '404');
      return notFoundArticle?.title ?? 'Page not found';
    }
    if (!this.id()) {
      return 'Welcome to the blog';
    }
    const article = this.$article();
    if (article) {
      return article.title;
    }
    return '';
  });

  $articleUrl = computed(() => {
    if (this.#skipInitialLoad()) {
      return undefined;
    }
    if (this.notFound()) {
      return '/assets/articles/404.md';
    }
    if (!this.blogList.hasLoaded()) {
      return undefined;
    }
    const article = this.$article();
    return article
      ? `/assets/articles/${article.name}.md`
      : '/assets/articles/404.md';
  });

  #articleMarkdown = httpResource.text(() => this.$articleUrl());

  articleContent = resource<ParsedArticle | undefined, string | undefined>({
    params: () =>
      this.#articleMarkdown.hasValue()
        ? this.#articleMarkdown.value()
        : undefined,
    loader: async ({ params, abortSignal }) => {
      if (!params) {
        return { html: 'blog not found' };
      }
      const { parser } = await import('./parser');
      const html = await parser(params);
      if (abortSignal.aborted) {
        return undefined;
      }
      return {
        html: this.#san.bypassSecurityTrustHtml(html),
        readingTimeMinutes: estimateReadingMinutes(params),
        markdownHeading: extractMarkdownHeading(params)
      };
    }
  });

  $articleHtml = computed(() =>
    this.articleContent.hasValue()
      ? this.articleContent.value()?.html
      : undefined
  );

  $readingTimeMinutes = computed(() =>
    this.$isRealArticle() && this.articleContent.hasValue()
      ? this.articleContent.value()?.readingTimeMinutes
      : undefined
  );

  constructor() {
    effect(() => {
      const markdownHeading = this.articleContent.hasValue()
        ? this.articleContent.value()?.markdownHeading
        : undefined;
      const pageTitle = this.$heading() || markdownHeading;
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

function estimateReadingMinutes(markdown: string): number {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()]/g, ' ');
  const words = plainText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / wordsPerMinute));
}

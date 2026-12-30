import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { Article } from '../article.interface';

/**
 * End-of-article author sign-off and previous/next published article navigation.
 */
@Component({
  selector: 'se-blog-author-footer',
  imports: [RouterLink],
  template: `
    <footer class="article-footer">
      @if (previousArticle() || nextArticle()) {
        <nav class="article-pager" aria-label="Adjacent articles">
          @if (previousArticle(); as prev) {
            <a class="pager-link prev" [routerLink]="['/blog', prev.name]">
              <span class="pager-label">Older article</span>
              <span class="pager-title">← {{ prev.title }}</span>
            </a>
          }
          @if (nextArticle(); as next) {
            <a class="pager-link next" [routerLink]="['/blog', next.name]">
              <span class="pager-label">Newer article</span>
              <span class="pager-title">{{ next.title }} →</span>
            </a>
          }
        </nav>
      }

      <section class="signoff" aria-label="Author sign-off">
        <img
          class="signoff-avatar"
          src="/assets/sander-avatar.webp"
          alt="Sander Elias"
          width="52"
          height="52"
          loading="lazy"
        />
        <div class="signoff-body">
          <p class="signoff-title">
            Written by <a routerLink="/blog/about">Sander Elias</a>
          </p>
          <p class="signoff-text">
            Software architect &amp; performance engineer. Thoughts, pushback,
            or want to collaborate? Reach out on
            <a
              href="https://bsky.app/profile/sanderelias.nl"
              target="_blank"
              rel="noopener noreferrer"
              >Bluesky</a
            >,
            <a
              href="https://mastodon.social/@sanderelias"
              target="_blank"
              rel="noopener noreferrer"
              >Mastodon</a
            >, or
            <a
              href="https://github.com/sanderelias"
              target="_blank"
              rel="noopener noreferrer"
              >GitHub</a
            >.
          </p>
        </div>
      </section>
    </footer>
  `,
  styleUrl: './blog-author-footer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlogAuthorFooter {
  previousArticle = input<Article | undefined>();
  nextArticle = input<Article | undefined>();
}

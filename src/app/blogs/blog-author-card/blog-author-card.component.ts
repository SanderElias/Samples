import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface AuthorLink {
  label: string;
  href: string;
  icon: string;
  external: boolean;
}

const authorLinks: AuthorLink[] = [
  {
    label: 'Bluesky',
    href: 'https://bsky.app/profile/sanderelias.nl',
    icon: '#icon-bsky',
    external: true
  },
  {
    label: 'GitHub',
    href: 'https://github.com/sanderelias',
    icon: '#icon-github',
    external: true
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/sanderelias/',
    icon: '#icon-linkedin',
    external: true
  },
  {
    label: 'Mastodon',
    href: 'https://mastodon.social/@sanderelias',
    icon: '#icon-mastodon',
    external: true
  },
  {
    label: 'CV & Website (sanderelias.nl)',
    href: 'https://sanderelias.nl/',
    icon: '#icon-globe',
    external: true
  },
  {
    label: 'Angular Samples',
    href: '/routeList',
    icon: '#icon-samples',
    external: false
  }
];

/**
 * Compact author profile card shown at the top of the blog sidebar.
 * Displays portrait, Angular GDE badge, short bio, and social/demo links.
 */
@Component({
  selector: 'se-blog-author-card',
  imports: [RouterLink],
  template: `
    <section class="author-card" aria-label="About Sander Elias">
      <div class="author-header">
        <a
          class="avatar-link"
          routerLink="/blog/about"
          aria-label="About Sander Elias"
        >
          <img
            class="avatar"
            src="/assets/sander-avatar.webp"
            alt="Sander Elias"
            width="68"
            height="68"
          />
        </a>
        <div class="identity">
          <a class="author-name" routerLink="/blog/about">Sander Elias</a>
          <a
            class="gde-badge"
            href="https://developers.google.com/community/experts/directory?text=Sander+Elias"
            target="_blank"
            rel="noopener noreferrer"
            title="Google Developer Expert in Angular & Web Technologies since 2016"
          >
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
              <use href="#icon-gde"></use>
            </svg>
            <span>Angular GDE</span>
          </a>
        </div>
      </div>

      <p class="bio">
        Frontend architect &amp; Angular GDE since 2016, co-founder of Dutch
        Angular Group. Helping teams ship faster, simpler web apps by using the
        platform.
      </p>

      <div class="social-links" aria-label="Links">
        @for (link of links; track link.href) {
          @if (link.external) {
            <a
              class="social-link"
              [href]="link.href"
              target="_blank"
              rel="noopener noreferrer"
              [attr.aria-label]="link.label"
              [title]="link.label"
            >
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                <use [attr.href]="link.icon"></use>
              </svg>
            </a>
          } @else {
            <a
              class="social-link"
              [routerLink]="link.href"
              [attr.aria-label]="link.label"
              [title]="link.label"
            >
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                <use [attr.href]="link.icon"></use>
              </svg>
            </a>
          }
        }
      </div>
    </section>
  `,
  styleUrl: './blog-author-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlogAuthorCard {
  protected readonly links = authorLinks;
}

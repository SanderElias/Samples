import type { Meta, Title } from '@angular/platform-browser';

import type { Article } from '../blogs/article.interface';
import { articleDisplayDate } from '../blogs/article-date';

import type { RouteInfo } from './RouteInfo';

const siteOrigin = 'https://samples.selias.dev';
const defaultSnapshotImage = '/assets/snapshots/blog.png';
const snapshotWidth = '1200';
const snapshotHeight = '628';

/**
 * Updates document title, SEO/Open Graph/Twitter meta tags, and canonical URL
 * for the active route. Uses `name` for standard/Twitter tags and `property`
 * for Open Graph/article tags so social crawlers parse them consistently.
 */
export const updateRouteInfo =
  (meta: Meta, title: Title, doc?: Document) =>
  (routeInfo: RouteInfo, article?: Article) => {
    if (!routeInfo?.path) {
      return;
    }

    try {
      const pageTitle = article?.title || routeInfo.title;
      const description = buildDescription(routeInfo, article);
      const canonicalPath =
        article?.published && article.name
          ? `/blog/${article.name}`
          : routeInfo.path;
      const pageUrl = new URL(canonicalPath, siteOrigin).href;
      const imageUrl = new URL(
        routeInfo.largeImage || defaultSnapshotImage,
        siteOrigin
      ).href;

      setMetaByName(meta, 'description', description);
      updateRobotsTag(meta, article);
      applyOpenGraphTags(meta, {
        pageTitle,
        description,
        imageUrl,
        pageUrl,
        article
      });
      applyTwitterTags(meta, { pageTitle, description, imageUrl, pageUrl });
      if (doc) {
        updateCanonicalLink(doc, pageUrl);
      }
      title.setTitle(pageTitle);
    } catch (error) {
      console.error(`Error updating meta tags for route ${routeInfo.path}:`, {
        article,
        error
      });
    }
  };

function buildDescription(routeInfo: RouteInfo, article?: Article): string {
  if (article) {
    return (
      article.description ||
      routeInfo.description ||
      `${article.title} — by Sander Elias`
    );
  }
  if (routeInfo.path === '/blog') {
    return (
      routeInfo.description ||
      'Articles and notes on Angular, CSS, and the web platform by Sander Elias.'
    );
  }
  return (
    routeInfo.description ||
    `Angular sample: ${routeInfo.title || routeInfo.path} by Sander Elias.`
  );
}

function setMetaByName(meta: Meta, name: string, content: string): void {
  meta.updateTag({ name, content }, `name="${name}"`);
}

function setMetaByProperty(
  meta: Meta,
  property: string,
  content: string
): void {
  meta.updateTag({ property, content }, `property="${property}"`);
}

function updateRobotsTag(meta: Meta, article?: Article): void {
  if (article && !article.published) {
    setMetaByName(meta, 'robots', 'noindex, nofollow');
    return;
  }
  meta.removeTag('name="robots"');
}

interface SocialCardData {
  pageTitle: string;
  description: string;
  imageUrl: string;
  pageUrl: string;
  article?: Article;
}

function applyOpenGraphTags(meta: Meta, card: SocialCardData): void {
  const { article, pageTitle, description, imageUrl, pageUrl } = card;
  if (article) {
    setMetaByProperty(meta, 'og:type', 'article');
    if (article.published) {
      setMetaByProperty(
        meta,
        'article:published_time',
        articleDisplayDate(article)
      );
    } else {
      meta.removeTag('property="article:published_time"');
    }
    setMetaByProperty(meta, 'article:author', 'Sander Elias');
    setMetaByProperty(meta, 'article:section', 'Blog-post');
    const tags = (article.tags || []).filter(Boolean).join(', ');
    if (tags) {
      setMetaByProperty(meta, 'article:tag', tags);
    } else {
      meta.removeTag('property="article:tag"');
    }
  } else {
    setMetaByProperty(meta, 'og:type', 'website');
  }

  setMetaByProperty(meta, 'og:title', pageTitle);
  setMetaByProperty(meta, 'og:description', description);
  setMetaByProperty(meta, 'og:image', imageUrl);
  setMetaByProperty(meta, 'og:image:type', 'image/png');
  setMetaByProperty(meta, 'og:image:width', snapshotWidth);
  setMetaByProperty(meta, 'og:image:height', snapshotHeight);
  setMetaByProperty(meta, 'og:url', pageUrl);
}

function applyTwitterTags(
  meta: Meta,
  card: Omit<SocialCardData, 'article'>
): void {
  setMetaByName(meta, 'twitter:card', 'summary_large_image');
  setMetaByName(meta, 'twitter:title', card.pageTitle);
  setMetaByName(meta, 'twitter:description', card.description);
  setMetaByName(meta, 'twitter:image', card.imageUrl);
  setMetaByName(meta, 'twitter:url', card.pageUrl);
}

function updateCanonicalLink(doc: Document, href: string): void {
  let link = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = doc.createElement('link');
    link.setAttribute('rel', 'canonical');
    doc.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

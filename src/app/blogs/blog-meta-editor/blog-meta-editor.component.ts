import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  inject,
  input,
  linkedSignal
} from '@angular/core';
import { form, FormField, maxLength, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';

import { formatArticleDate } from '../article-date';

import { BlogMetaStore } from './blog-meta.service';

interface ArticleMetaFormModel {
  description: string;
  tags: string;
}

const maxDescriptionLength = 500;
const maxTagsLength = 500;

/**
 * Local development editor for `articles/articleList.json` metadata.
 * Keeps `title` read-only because Markdown `# H1` headings own it via
 * `scripts/blogScan.ts`, and syncs the selected article with the route URL.
 */
@Component({
  selector: 'se-blog-meta-editor',
  imports: [FormField, RouterLink],
  providers: [BlogMetaStore],
  templateUrl: './blog-meta-editor.component.html',
  styleUrl: './blog-meta-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export default class BlogMetaEditor {
  readonly store = inject(BlogMetaStore);
  #router = inject(Router);
  #doc = inject(DOCUMENT);

  readonly id = input<string>();
  readonly maxDescriptionLength = maxDescriptionLength;
  readonly formatDate = formatArticleDate;

  #selectedId = linkedSignal(() => this.id() ?? '');

  readonly $requestedId = computed(() => this.#selectedId().trim());

  readonly $selectedArticle = computed(() =>
    this.store.findArticle(this.$requestedId() || undefined)
  );

  readonly $selectedId = computed(() => this.$selectedArticle()?.id ?? '');

  #model = linkedSignal<ArticleMetaFormModel>(() => {
    const article = this.$selectedArticle();
    return {
      description: article?.description ?? '',
      tags: article?.tags.join(', ') ?? ''
    };
  });

  readonly articleForm = form(this.#model, path => {
    maxLength(path.description, maxDescriptionLength, {
      message: `Description must be ${maxDescriptionLength} characters or fewer.`
    });
    maxLength(path.tags, maxTagsLength, {
      message: `Tags must be ${maxTagsLength} characters or fewer.`
    });
  });

  selectArticle(articleId: string, picker?: HTMLSelectElement): void {
    const currentId = this.$selectedId();
    if (articleId === currentId) {
      return;
    }
    if (this.articleForm().dirty() && !this.#confirmDiscard()) {
      if (picker) {
        picker.value = currentId;
      }
      return;
    }

    this.#selectedId.set(articleId);
    this.articleForm().reset();
    this.store.clearMessages();
    void this.#router.navigate(['/blog/meta-edit', articleId], {
      replaceUrl: true
    });
  }

  save(event: SubmitEvent): void {
    event.preventDefault();
    void submit(this.articleForm, async () => this.#persist(false));
  }

  publish(): void {
    void submit(this.articleForm, async () => this.#persist(true));
  }

  async #persist(publish: boolean): Promise<void> {
    const article = this.$selectedArticle();
    if (!article) {
      return;
    }
    const { description, tags } = this.#model();
    const updated = await this.store.save(article.id, {
      description,
      tags: parseTags(tags),
      ...(publish ? { publish: true } : {})
    });
    if (updated) {
      this.articleForm().reset();
    }
  }

  #confirmDiscard(): boolean {
    const confirmFn = this.#doc.defaultView?.confirm;
    return confirmFn ? confirmFn('Discard unsaved metadata changes?') : true;
  }
}

export function parseTags(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map(tag => tag.trim())
        .filter(Boolean)
    )
  ];
}

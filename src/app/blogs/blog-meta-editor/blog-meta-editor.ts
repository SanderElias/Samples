import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  linkedSignal,
  resource,
  signal
} from '@angular/core';
import {
  form,
  FormField,
  maxLength,
  required,
  submit
} from '@angular/forms/signals';

import type { Article } from '../article.interface';

interface ArticleFormModel {
  title: string;
  description: string;
  tags: string;
}

@Component({
  selector: 'se-blog-meta-editor',
  imports: [DatePipe, FormField],
  templateUrl: './blog-meta-editor.html',
  styleUrl: './blog-meta-editor.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export default class BlogMetaEditor {
  articles = resource<Article[], undefined>({
    loader: async ({ abortSignal }) => {
      const response = await fetch('/api/blog-meta/articles', {
        signal: abortSignal
      });
      return this.#readResponse<Article[]>(response);
    }
  });

  $articles = computed(() =>
    this.articles.hasValue()
      ? [...this.articles.value()].sort((a, b) =>
          b.dateAdded.localeCompare(a.dateAdded)
        )
      : []
  );

  $selectedId = linkedSignal<string>(() =>
    String(this.$articles()[0]?.id ?? '')
  );

  $selectedArticle = computed(() =>
    this.$articles().find(article => article.id === this.$selectedId())
  );

  $model = linkedSignal<ArticleFormModel>(() => {
    const article = this.$selectedArticle();
    return {
      title: article?.title ?? '',
      description: article?.description ?? '',
      tags: article?.tags.join(', ') ?? ''
    };
  });

  articleForm = form(this.$model, path => {
    required(path.title, { message: 'Title is required.' });
    maxLength(path.title, 160);
    maxLength(path.description, 500);
    maxLength(path.tags, 500);
  });

  $saving = signal(false);
  $status = signal('');
  $error = signal('');

  selectArticle(articleId: string): void {
    this.$selectedId.set(articleId);
    this.$status.set('');
    this.$error.set('');
  }

  save(event: SubmitEvent): void {
    event.preventDefault();
    void submit(this.articleForm, async () => this.#save(false));
  }

  publish(): void {
    void submit(this.articleForm, async () => this.#save(true));
  }

  async #save(publish: boolean): Promise<void> {
    const article = this.$selectedArticle();
    if (!article || this.$saving()) {
      return;
    }

    this.$saving.set(true);
    this.$status.set('');
    this.$error.set('');
    try {
      const response = await fetch(`/api/blog-meta/articles/${article.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: this.$model().title,
          description: this.$model().description,
          tags: parseTags(this.$model().tags),
          ...(publish ? { publish: true } : {})
        })
      });
      const updated = await this.#readResponse<Article>(response);
      this.articles.set(
        this.$articles().map(current =>
          current.id === updated.id ? updated : current
        )
      );
      this.$status.set(
        publish ? `Published “${updated.title}”.` : `Saved “${updated.title}”.`
      );
    } catch (error) {
      this.$error.set(
        error instanceof Error ? error.message : 'Unable to save metadata.'
      );
    } finally {
      this.$saving.set(false);
    }
  }

  async #readResponse<T>(response: Response): Promise<T> {
    const body: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof body === 'object' &&
        body !== null &&
        'error' in body &&
        typeof body.error === 'string'
          ? body.error
          : `Request failed with status ${response.status}.`;
      throw new Error(message);
    }
    return body as T;
  }
}

function parseTags(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map(tag => tag.trim())
        .filter(Boolean)
    )
  ];
}

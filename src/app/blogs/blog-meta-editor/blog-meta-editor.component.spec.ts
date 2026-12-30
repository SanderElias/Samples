import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Id } from '../../in-mem-sample/in-mem.model';
import type { Article } from '../article.interface';
import { Bloglist } from '../bloglist';

import BlogMetaEditor, { parseTags } from './blog-meta-editor.component';

const sampleArticles: Article[] = [
  {
    id: 'w2jw3vjIgFcpjrmo' as Id,
    name: 'about',
    title: "What's this all 'bout?",
    description: 'About page',
    tags: ['meta'],
    published: true,
    dateAdded: '2025-12-19T05:57:13.532Z',
    datePublished: '2025-12-20T05:57:13.532Z'
  },
  {
    id: 'draftId123456789' as Id,
    name: 'draft-post',
    title: 'Draft Post From Markdown',
    description: 'Initial draft summary',
    tags: ['angular'],
    published: false,
    dateAdded: '2026-12-21T10:00:00.000Z'
  }
];

describe('BlogMetaEditor', () => {
  let httpMock: HttpTestingController;
  let reloadSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    reloadSpy = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Bloglist, useValue: { reload: reloadSpy } },
        provideRouter(
          [
            { path: 'blog/meta-edit', component: BlogMetaEditor },
            { path: 'blog/meta-edit/:id', component: BlogMetaEditor }
          ],
          withComponentInputBinding()
        )
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  async function mountEditor(url = '/blog/meta-edit') {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, BlogMetaEditor);
    const req = httpMock.expectOne('/api/blog-meta/articles');
    req.flush(sampleArticles);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { harness, component };
  }

  it('selects article from the URL and displays the Markdown-owned title as read-only', async () => {
    const { harness, component } = await mountEditor('/blog/meta-edit/about');

    expect(component.$selectedArticle()?.name).toBe('about');
    const host = harness.routeNativeElement as HTMLElement;
    expect(host.querySelector('.readonly-value')?.textContent?.trim()).toBe(
      "What's this all 'bout?"
    );
    expect(host.textContent).toContain('articles/about.md');
    expect(host.querySelector('input[type="text"][name="title"]')).toBeNull();
  });

  it('shows a not-found error without rendering a form when an explicit route ID does not match', async () => {
    const { harness, component } = await mountEditor(
      '/blog/meta-edit/typo-slug'
    );

    expect(component.$selectedArticle()).toBeUndefined();
    const host = harness.routeNativeElement as HTMLElement;
    expect(host.querySelector('form')).toBeNull();
    expect(host.querySelector('.message.error')?.textContent).toContain(
      'typo-slug'
    );

    component.selectArticle('about');
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component.$selectedArticle()?.name).toBe('about');
    expect(host.querySelector('form')).not.toBeNull();
  });

  it('sends description, deduplicated tags, and publish flag without title on publish', async () => {
    const { harness, component } = await mountEditor(
      '/blog/meta-edit/draftId123456789'
    );

    component.articleForm.description().value.set('Ready to ship');
    component.articleForm.tags().value.set('Angular, Signals, Angular, ');
    component.publish();

    const patchReq = httpMock.expectOne(
      '/api/blog-meta/articles/draftId123456789'
    );
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      description: 'Ready to ship',
      tags: ['Angular', 'Signals'],
      publish: true
    });
    expect('title' in patchReq.request.body).toBe(false);

    patchReq.flush({
      ...sampleArticles[1],
      description: 'Ready to ship',
      tags: ['Angular', 'Signals'],
      published: true,
      datePublished: '2026-12-22T10:00:00.000Z'
    });
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(component.store.status()).toBe(
      'Published “Draft Post From Markdown”.'
    );
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(component.articleForm().dirty()).toBe(false);
  });

  it('surfaces maxLength validation errors for description and disables submit', async () => {
    const { harness, component } = await mountEditor(
      '/blog/meta-edit/draftId123456789'
    );

    component.articleForm.description().value.set('x'.repeat(501));
    component.articleForm.description().markAsDirty();
    harness.detectChanges();

    const host = harness.routeNativeElement as HTMLElement;
    expect(host.querySelector('.field-error')?.textContent).toContain('500');
    const submitBtn = host.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    );
    expect(submitBtn?.disabled).toBe(true);
  });

  it('prompts before discarding dirty edits when switching articles', async () => {
    const { harness, component } = await mountEditor(
      '/blog/meta-edit/draftId123456789'
    );
    const doc = TestBed.inject(DOCUMENT);
    const confirmSpy = vi
      .spyOn(doc.defaultView!, 'confirm')
      .mockReturnValue(false);

    component.articleForm.description().value.set('Unsaved edit');
    component.articleForm.description().markAsDirty();

    const picker = (harness.routeNativeElement as HTMLElement).querySelector(
      'select'
    )!;
    component.selectArticle('w2jw3vjIgFcpjrmo', picker);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(component.$selectedId()).toBe('draftId123456789');

    confirmSpy.mockReturnValue(true);
    component.selectArticle('w2jw3vjIgFcpjrmo', picker);
    await harness.fixture.whenStable();

    expect(component.$selectedId()).toBe('w2jw3vjIgFcpjrmo');
    expect(component.articleForm().dirty()).toBe(false);
  });

  it('shows a readable message when the local metadata server is unreachable', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/blog/meta-edit', BlogMetaEditor);

    const req = httpMock.expectOne('/api/blog-meta/articles');
    req.flush('Bad Gateway', { status: 502, statusText: 'Bad Gateway' });
    await harness.fixture.whenStable();
    harness.detectChanges();

    const host = harness.routeNativeElement as HTMLElement;
    expect(host.querySelector('.message.error')?.textContent).toContain(
      'Local blog metadata server is not reachable (HTTP 502)'
    );
  });

  it('parses and deduplicates comma-separated tags', () => {
    expect(parseTags(' Angular , Signals, , Angular ')).toEqual([
      'Angular',
      'Signals'
    ]);
  });
});

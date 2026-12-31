import type { Signal, WritableSignal } from '@angular/core';
import { computed, Service, signal } from '@angular/core';

export interface StepEntry {
  id: Signal<number>;
  disabled: Signal<boolean>;
  element: HTMLElement;
}

const compareDomOrder = (a: StepEntry, b: StepEntry): number => {
  if (typeof Node === 'undefined' || !a.element?.compareDocumentPosition) {
    return 0;
  }
  const pos = a.element.compareDocumentPosition(b.element);
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
};

@Service({ autoProvided: false })
export class StepDataService {
  #selected: WritableSignal<number> = signal(-1);
  readonly #steps = signal<StepEntry[]>([]);

  readonly selected = computed(() => this.#selected());

  /** Registered steps sorted by actual DOM order (handles dynamic `@if` insertions). */
  readonly orderedSteps = computed(() =>
    this.#steps().toSorted(compareDomOrder)
  );

  readonly #enabledIds = computed(() =>
    this.orderedSteps()
      .filter(step => !step.disabled())
      .map(step => step.id())
  );

  readonly canPrev = computed(() => {
    const idx = this.#enabledIds().indexOf(this.#selected());
    return idx > 0;
  });

  readonly canNext = computed(() => {
    const ids = this.#enabledIds();
    const idx = ids.indexOf(this.#selected());
    return ids.length > 0 && idx < ids.length - 1;
  });

  /** Connects the host's `model()` as the single source of truth. */
  connect(selected: WritableSignal<number>) {
    this.#selected = selected;
  }

  register(entry: StepEntry): () => void {
    this.#steps.update(list => [...list, entry]);
    return () =>
      this.#steps.update(list => list.filter(item => item !== entry));
  }

  select(id?: number) {
    if (id === undefined || id === this.#selected()) return;
    const target = this.#steps().find(step => step.id() === id);
    if (target?.disabled()) return;
    this.#selected.set(id);
  }

  prev() {
    const ids = this.#enabledIds();
    const idx = ids.indexOf(this.#selected());
    if (idx > 0) this.#selected.set(ids[idx - 1]);
  }

  next() {
    const ids = this.#enabledIds();
    const idx = ids.indexOf(this.#selected());
    if (idx === -1 && ids.length > 0) {
      this.#selected.set(ids[0]);
    } else if (idx >= 0 && idx < ids.length - 1) {
      this.#selected.set(ids[idx + 1]);
    }
  }
}

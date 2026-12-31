import type { Signal, WritableSignal } from '@angular/core';
import { computed, Service, signal } from '@angular/core';

export interface StepEntry {
  id: Signal<number>;
  disabled: Signal<boolean>;
  element: HTMLElement;
}

const compareDomOrder = (left: StepEntry, right: StepEntry): number => {
  if (typeof Node === 'undefined' || !left.element?.compareDocumentPosition) {
    return 0;
  }
  const position = left.element.compareDocumentPosition(right.element);
  if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
};

/**
 * Component-scoped state coordinating `<se-steps>` and its `<se-step>` items.
 * Provided on `<se-steps>` so multiple steppers on the same page stay isolated.
 */
@Service({ autoProvided: false })
export class StepData {
  #selected: WritableSignal<number> = signal(-1);
  readonly #steps = signal<StepEntry[]>([]);

  readonly selected = computed(() => this.#selected());

  /** Registered steps sorted by actual DOM order so dynamic `@if` steps navigate cleanly. */
  readonly orderedSteps = computed(() =>
    this.#steps().toSorted(compareDomOrder)
  );

  readonly #enabledIds = computed(() =>
    this.orderedSteps()
      .filter(step => !step.disabled())
      .map(step => step.id())
  );

  readonly canPrev = computed(() => {
    const index = this.#enabledIds().indexOf(this.#selected());
    return index > 0;
  });

  readonly canNext = computed(() => {
    const ids = this.#enabledIds();
    const index = ids.indexOf(this.#selected());
    return ids.length > 0 && index < ids.length - 1;
  });

  /** Connects the host's `model()` directly so there is one source of truth. */
  connect(selected: WritableSignal<number>) {
    this.#selected = selected;
  }

  /** Registers a step and returns a cleanup function to unregister it on destroy. */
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
    const index = ids.indexOf(this.#selected());
    if (index > 0) this.#selected.set(ids[index - 1]);
  }

  next() {
    const ids = this.#enabledIds();
    const index = ids.indexOf(this.#selected());
    if (index === -1 && ids.length > 0) {
      this.#selected.set(ids[0]);
      return;
    }
    if (index >= 0 && index < ids.length - 1) {
      this.#selected.set(ids[index + 1]);
    }
  }
}

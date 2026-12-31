import {
  booleanAttribute,
  Component,
  computed,
  contentChildren,
  effect,
  input,
  model
} from '@angular/core';

import { CcStep } from '../cc-step/cc-step.component';

@Component({
  selector: 'se-cc-steps',
  template: `<ng-content />`,
  styleUrl: '../steps/steps.component.css'
})
export class CcSteps {
  readonly selectedStepId = model(-1);
  /** Toggleable in the demo to show the `{ descendants: true }` gotcha live. */
  readonly descendants = input(true, { transform: booleanAttribute });

  // Angular NG1053 disallows ES `#private` on signal queries (`contentChildren`).
  protected readonly directSteps = contentChildren(CcStep);
  protected readonly allSteps = contentChildren(CcStep, {
    descendants: true
  });

  readonly steps = computed(() =>
    this.descendants() ? this.allSteps() : this.directSteps()
  );

  readonly directCount = computed(() => this.directSteps().length);
  readonly descendantCount = computed(() => this.allSteps().length);

  readonly #enabledIds = computed(() =>
    this.steps()
      .filter(step => !step.disabled())
      .map(step => step.stepId())
      .filter((id): id is number => id !== undefined)
  );

  readonly canPrev = computed(() => {
    const index = this.#enabledIds().indexOf(this.selectedStepId());
    return index > 0;
  });

  readonly canNext = computed(() => {
    const ids = this.#enabledIds();
    const index = ids.indexOf(this.selectedStepId());
    return ids.length > 0 && index < ids.length - 1;
  });

  // Parent has to push `selected` down to each queried child...
  #syncSelected = effect(() => {
    const current = this.selectedStepId();
    const visibleSteps = this.steps();
    for (const step of this.allSteps()) {
      step.selected.set(
        visibleSteps.includes(step) && step.stepId() === current
      );
    }
  });

  // ...and subscribe to each queried child's output manually.
  #wireClicks = effect(onCleanup => {
    const subscriptions = this.steps().map(step =>
      step.activated.subscribe(id => this.select(id))
    );
    onCleanup(() => subscriptions.forEach(sub => sub.unsubscribe()));
  });

  select(id: number) {
    const target = this.steps().find(step => step.stepId() === id);
    if (!target || target.disabled()) return;
    this.selectedStepId.set(id);
  }

  prev() {
    const ids = this.#enabledIds();
    const index = ids.indexOf(this.selectedStepId());
    if (index > 0) this.selectedStepId.set(ids[index - 1]);
  }

  next() {
    const ids = this.#enabledIds();
    const index = ids.indexOf(this.selectedStepId());
    if (index === -1 && ids.length > 0) {
      this.selectedStepId.set(ids[0]);
      return;
    }
    if (index >= 0 && index < ids.length - 1) {
      this.selectedStepId.set(ids[index + 1]);
    }
  }
}

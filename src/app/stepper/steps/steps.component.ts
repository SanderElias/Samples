import { Component, computed, inject, model } from '@angular/core';

import { StepData } from '../step-data.service';

@Component({
  selector: 'se-steps',
  template: `<ng-content />`,
  styleUrl: './steps.component.css',
  providers: [StepData]
})
export class Steps {
  readonly #stepData = inject(StepData);
  readonly selectedStepId = model(-1);

  readonly stepCount = computed(() => this.#stepData.orderedSteps().length);
  readonly canPrev = this.#stepData.canPrev;
  readonly canNext = this.#stepData.canNext;

  constructor() {
    this.#stepData.connect(this.selectedStepId);
  }

  prev() {
    this.#stepData.prev();
  }

  next() {
    this.#stepData.next();
  }
}

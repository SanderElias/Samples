import { Component, computed, inject, model } from '@angular/core';

import { StepDataService } from '../step-data.service';

@Component({
  selector: 'se-steps',
  template: `<ng-content />`,
  styleUrl: './steps.component.css',
  providers: [StepDataService]
})
export class StepsComponent {
  readonly #sd = inject(StepDataService);
  readonly selectedStepId = model(-1);

  readonly stepCount = computed(() => this.#sd.orderedSteps().length);
  readonly canPrev = this.#sd.canPrev;
  readonly canNext = this.#sd.canNext;

  constructor() {
    this.#sd.connect(this.selectedStepId);
  }

  prev() {
    this.#sd.prev();
  }

  next() {
    this.#sd.next();
  }
}

import type { OnInit } from '@angular/core';
import {
  booleanAttribute,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal
} from '@angular/core';

import { StepData } from '../step-data.service';

@Component({
  selector: 'se-step',
  template: `
    <button
      type="button"
      [disabled]="disabled()"
      [attr.aria-current]="isSelected() ? 'step' : null"
      (click)="select()"
    >
      <span class="circle" aria-hidden="true"></span>
      <ng-content />
    </button>
  `,
  styleUrl: './step.component.css',
  host: {
    '[class.selected]': 'isSelected()',
    '[class.disabled]': 'disabled()',
    '[class.touched]': 'touched()'
  }
})
export class Step implements OnInit {
  readonly #stepData = inject(StepData, { optional: true });
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #destroyRef = inject(DestroyRef);

  readonly stepId = input.required<number>();
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly #touched = signal(false);
  protected readonly touched = this.#touched.asReadonly();
  protected readonly isSelected = computed(
    () => this.#stepData?.selected() === this.stepId()
  );

  constructor() {
    if (!this.#stepData) {
      throw new Error(
        '[Step] <se-step> must be used inside a <se-steps> container.'
      );
    }
  }

  // Register after inputs are bound so `stepId()` is available immediately (SSR-safe).
  ngOnInit() {
    const unregister = this.#stepData!.register({
      id: this.stepId,
      disabled: this.disabled,
      element: this.#element
    });
    this.#destroyRef.onDestroy(unregister);
  }

  protected select() {
    if (this.disabled()) return;
    this.#touched.set(true);
    this.#stepData?.select(this.stepId());
  }
}

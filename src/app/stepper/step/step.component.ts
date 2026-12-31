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

import { StepDataService } from '../step-data.service';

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
export class StepComponent implements OnInit {
  readonly #sd = inject(StepDataService, { optional: true });
  readonly #elm = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #destroyRef = inject(DestroyRef);

  readonly stepId = input.required<number>();
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly #touched = signal(false);
  protected readonly touched = this.#touched.asReadonly();
  protected readonly isSelected = computed(
    () => this.#sd?.selected() === this.stepId()
  );

  constructor() {
    if (!this.#sd) {
      throw new Error(
        '[StepComponent] <se-step> must be used inside a <se-steps> container.'
      );
    }
  }

  ngOnInit() {
    const unregister = this.#sd!.register({
      id: this.stepId,
      disabled: this.disabled,
      element: this.#elm
    });
    this.#destroyRef.onDestroy(unregister);
  }

  protected select() {
    if (this.disabled()) return;
    this.#touched.set(true);
    this.#sd?.select(this.stepId());
  }
}

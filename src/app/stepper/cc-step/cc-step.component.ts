import {
  booleanAttribute,
  Component,
  input,
  output,
  signal
} from '@angular/core';

@Component({
  selector: 'se-cc-step',
  template: `
    <button
      type="button"
      [disabled]="disabled()"
      [attr.aria-current]="selected() ? 'step' : null"
      (click)="activate()"
    >
      <span class="circle" aria-hidden="true"></span>
      <ng-content />
    </button>
  `,
  styleUrl: '../step/step.component.css',
  host: {
    '[class.selected]': 'selected()',
    '[class.disabled]': 'disabled()',
    '[class.touched]': 'touched()'
  }
})
export class CcStepComponent {
  // Cannot safely use `input.required()` here: `contentChildren()` exposes
  // newly mounted `@if` children before Angular binds their inputs (NG0950).
  readonly stepId = input<number>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly activated = output<number>();

  /** Managed by the parent `CcStepsComponent` via `contentChildren()`. */
  readonly selected = signal(false);
  readonly #touched = signal(false);
  protected readonly touched = this.#touched.asReadonly();

  protected activate() {
    const id = this.stepId();
    if (this.disabled() || id === undefined) return;
    this.#touched.set(true);
    this.activated.emit(id);
  }
}

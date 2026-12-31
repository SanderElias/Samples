import { Component, signal } from '@angular/core';

import { CcStepComponent } from './cc-step/cc-step.component';
import { CcStepsComponent } from './cc-steps/cc-steps.component';
import { StepComponent } from './step/step.component';
import { StepsComponent } from './steps/steps.component';

const diStepperParts = [StepsComponent, StepComponent] as const;
const ccStepperParts = [CcStepsComponent, CcStepComponent] as const;

@Component({
  selector: 'se-stepper',
  imports: [...diStepperParts, ...ccStepperParts],
  template: `
    <h1>Compound Stepper: DI vs. <code>contentChildren()</code></h1>

    <section class="controls">
      <label class="toggle">
        <input
          type="checkbox"
          [checked]="showOptionalStep()"
          (change)="showOptionalStep.set($any($event.target).checked)"
        />
        Show optional Step 2.5 (<code>&#64;if</code> inserted in the middle)
      </label>

      <label class="toggle">
        <input
          type="checkbox"
          [checked]="useDescendants()"
          (change)="useDescendants.set($any($event.target).checked)"
        />
        Use <code>&#123; descendants: true &#125;</code> on
        <code>contentChildren()</code> stepper
      </label>
    </section>

    <section class="demo-card">
      <header>
        <h2>1. Component-scoped DI (<code>&lt;se-steps&gt;</code>)</h2>
        <span class="meta">
          Selected: <strong>{{ diStep() }}</strong> · Registered steps:
          <strong>{{ diSteps.stepCount() }}</strong>
        </span>
      </header>
      <p class="hint">
        Each <code>&lt;se-step&gt;</code> injects
        <code>StepDataService</code> directly — wrapping Step 3 in a
        <code>&lt;div&gt;</code> makes zero difference, and Prev/Next follow DOM
        order via <code>compareDocumentPosition()</code>.
      </p>

      <se-steps #diSteps [(selectedStepId)]="diStep">
        <se-step [stepId]="1"><span>Step 1</span></se-step>
        <se-step [stepId]="2"><span>Step 2</span></se-step>
        @if (showOptionalStep()) {
          <se-step [stepId]="2.5"><span>Step 2.5 (optional)</span></se-step>
        }
        <div class="wrapped" title="Wrapped inside a div">
          <se-step [stepId]="3"><span>Step 3 (wrapped)</span></se-step>
        </div>
        <se-step [stepId]="4" disabled><span>Step 4 (disabled)</span></se-step>
      </se-steps>

      <div class="nav">
        <button
          type="button"
          [disabled]="!diSteps.canPrev()"
          (click)="diSteps.prev()"
        >
          ← Prev
        </button>
        <button
          type="button"
          [disabled]="!diSteps.canNext()"
          (click)="diSteps.next()"
        >
          Next →
        </button>
      </div>
    </section>

    <section class="demo-card">
      <header>
        <h2>
          2. <code>contentChildren()</code> (<code>&lt;se-cc-steps&gt;</code>)
        </h2>
        <span class="meta">
          Selected: <strong>{{ ccStep() }}</strong> · Query sees:
          <strong>{{ ccSteps.steps().length }}</strong>
          (direct: {{ ccSteps.directCount() }}, descendants:
          {{ ccSteps.descendantCount() }})
        </span>
      </header>
      <p class="hint">
        <code>CcStepsComponent</code> queries
        <code>CcStepComponent</code> tokens directly, pushes
        <code>selected</code> down via an <code>effect()</code>, and subscribes
        to child outputs manually.
      </p>

      @if (!useDescendants()) {
        <p class="warning" role="status">
          Wrapped Step 3 vanished from <code>contentChildren()</code>! Without
          <code>&#123; descendants: true &#125;</code>, clicking Step 3 does
          nothing and Prev/Next skip right over it.
        </p>
      }

      <se-cc-steps
        #ccSteps
        [(selectedStepId)]="ccStep"
        [descendants]="useDescendants()"
      >
        <se-cc-step [stepId]="1"><span>Step 1</span></se-cc-step>
        <se-cc-step [stepId]="2"><span>Step 2</span></se-cc-step>
        @if (showOptionalStep()) {
          <se-cc-step [stepId]="2.5"
            ><span>Step 2.5 (optional)</span></se-cc-step
          >
        }
        <div class="wrapped" title="Wrapped inside a div">
          <se-cc-step [stepId]="3"><span>Step 3 (wrapped)</span></se-cc-step>
        </div>
        <se-cc-step [stepId]="4" disabled>
          <span>Step 4 (disabled)</span>
        </se-cc-step>
      </se-cc-steps>

      <div class="nav">
        <button
          type="button"
          [disabled]="!ccSteps.canPrev()"
          (click)="ccSteps.prev()"
        >
          ← Prev
        </button>
        <button
          type="button"
          [disabled]="!ccSteps.canNext()"
          (click)="ccSteps.next()"
        >
          Next →
        </button>
      </div>
    </section>

    <section class="demo-card">
      <header>
        <h2>3. Native radio buttons (use the platform)</h2>
        <span class="meta">
          Selected: <strong>{{ radioStep() }}</strong>
        </span>
      </header>
      <fieldset>
        @for (step of radioSteps; track step.stepNumber) {
          <label>
            <span>
              <span class="id">{{ step.stepNumber }}</span>
              {{ step.stepName }}
            </span>
            <input
              name="stepperRadioGroup"
              type="radio"
              [checked]="radioStep() === step.stepNumber"
              [value]="step.stepNumber"
              (change)="radioStep.set(step.stepNumber)"
            />
          </label>
        }
      </fieldset>
    </section>
  `,
  styleUrl: './stepper.component.css'
})
export class StepperComponent {
  readonly radioSteps = [
    { stepNumber: 1, stepName: 'Step 1' },
    { stepNumber: 2, stepName: 'Step 2' },
    { stepNumber: 3, stepName: 'Step 3' }
  ];

  readonly showOptionalStep = signal(false);
  readonly useDescendants = signal(true);
  readonly diStep = signal(1);
  readonly ccStep = signal(1);
  readonly radioStep = signal(1);
}

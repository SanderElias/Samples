import { Component, signal } from '@angular/core';

import { CcStep } from './cc-step/cc-step.component';
import { CcSteps } from './cc-steps/cc-steps.component';
import { Step } from './step/step.component';
import { Steps } from './steps/steps.component';

const diStepperParts = [Steps, Step] as const;
const ccStepperParts = [CcSteps, CcStep] as const;

@Component({
  selector: 'se-stepper',
  imports: [...diStepperParts, ...ccStepperParts],
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.css'
})
export class Stepper {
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

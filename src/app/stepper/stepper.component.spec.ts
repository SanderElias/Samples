import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { StepComponent } from './step/step.component';
import { StepperComponent } from './stepper.component';
import { StepsComponent } from './steps/steps.component';

@Component({
  imports: [StepComponent],
  template: `<se-step [stepId]="1">Orphan</se-step>`
})
class OrphanStepHost {}

@Component({
  imports: [StepsComponent, StepComponent],
  template: `
    <se-steps [(selectedStepId)]="selected">
      <se-step [stepId]="0">Zero</se-step>
      <se-step [stepId]="1">One</se-step>
    </se-steps>
  `
})
class ZeroIdHost {
  selected = signal(1);
}

describe('StepperComponent (DI vs. contentChildren)', () => {
  it('DI stepper tracks wrapped steps, syncs model, respects disabled, and keeps DOM order on @if toggle', () => {
    const fixture = TestBed.createComponent(StepperComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const diCard = host.querySelectorAll('.demo-card')[0];
    const diButtons = () =>
      Array.from(diCard.querySelectorAll<HTMLButtonElement>('se-step button'));
    const nextBtn =
      diCard.querySelectorAll<HTMLButtonElement>('.nav button')[1];
    const prevBtn =
      diCard.querySelectorAll<HTMLButtonElement>('.nav button')[0];

    expect(diButtons().length).toBe(4);
    expect(cmp.diStep()).toBe(1);

    // Toggle optional Step 2.5 in the middle of the DOM
    cmp.showOptionalStep.set(true);
    fixture.detectChanges();
    expect(diButtons().length).toBe(5);

    // Navigate with Next: should follow DOM order 1 -> 2 -> 2.5 -> 3 (and stop before disabled 4)
    nextBtn.click();
    fixture.detectChanges();
    expect(cmp.diStep()).toBe(2);

    nextBtn.click();
    fixture.detectChanges();
    expect(cmp.diStep()).toBe(2.5);

    nextBtn.click();
    fixture.detectChanges();
    expect(cmp.diStep()).toBe(3);

    // Step 4 is disabled so Next must be disabled
    expect(nextBtn.disabled).toBe(true);

    // Prev goes back to 2.5
    prevBtn.click();
    fixture.detectChanges();
    expect(cmp.diStep()).toBe(2.5);

    // Hiding optional step unregisters it cleanly
    cmp.showOptionalStep.set(false);
    fixture.detectChanges();
    expect(diButtons().length).toBe(4);

    // Programmatic update from parent still reflects in <se-step>
    cmp.diStep.set(1);
    fixture.detectChanges();
    expect(diButtons()[0].getAttribute('aria-current')).toBe('step');
  });

  it('contentChildren() stepper misses wrapped Step 3 without { descendants: true } and finds it with it', () => {
    const fixture = TestBed.createComponent(StepperComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const ccCard = host.querySelectorAll('.demo-card')[1];
    const ccButtons = () =>
      Array.from(
        ccCard.querySelectorAll<HTMLButtonElement>('se-cc-step button')
      );
    const nextBtn =
      ccCard.querySelectorAll<HTMLButtonElement>('.nav button')[1];

    // With descendants=true (default): 1 -> 2 -> 3 works
    nextBtn.click();
    fixture.detectChanges();
    expect(cmp.ccStep()).toBe(2);

    nextBtn.click();
    fixture.detectChanges();
    expect(cmp.ccStep()).toBe(3);

    // Turn off descendants: wrapped Step 3 disappears from contentChildren()
    cmp.ccStep.set(2);
    cmp.useDescendants.set(false);
    fixture.detectChanges();

    // Next is disabled because Step 3 is invisible and Step 4 is disabled
    expect(nextBtn.disabled).toBe(true);

    // Clicking wrapped Step 3 directly does nothing without { descendants: true }
    ccButtons()[2].click();
    fixture.detectChanges();
    expect(cmp.ccStep()).toBe(2);

    // Re-enabling descendants restores wrapped Step 3
    cmp.useDescendants.set(true);
    fixture.detectChanges();
    expect(nextBtn.disabled).toBe(false);
    ccButtons()[2].click();
    fixture.detectChanges();
    expect(cmp.ccStep()).toBe(3);
  });

  it('DI stepper supports stepId = 0', () => {
    const fixture = TestBed.createComponent(ZeroIdHost);
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('se-step button');
    buttons[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selected()).toBe(0);
  });

  it('throws a clear error when <se-step> is used outside <se-steps>', () => {
    expect(() => TestBed.createComponent(OrphanStepHost)).toThrowError(
      /<se-step> must be used inside a <se-steps> container/
    );
  });
});

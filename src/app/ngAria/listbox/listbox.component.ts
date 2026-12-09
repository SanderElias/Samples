import { Component, signal, viewChild } from '@angular/core';
import { Listbox, Option } from '@angular/aria/listbox';
import type { AfterViewInit, ElementRef } from '@angular/core';

@Component({
  imports: [Listbox, Option],
  selector: 'se-listbox',
  styleUrl: './listbox.component.css',
  template: `
    <h2 id="sample-options-label">Sample options</h2>
    <ul
      ngListbox
      aria-labelledby="sample-options-label"
      [(value)]="selectedOptions"
    >
      <li #firstOption autofocus ngOption value="Option 1">Option 1</li>
      <li ngOption value="Option 2">Option 2</li>
      <li ngOption value="Option 3">Option 3</li>
    </ul>
    <p class="selection" role="status">
      Selected: {{ selectedOptions()[0] ?? 'None' }}
    </p>
  `
})
export class ListboxComponent implements AfterViewInit {
  selectedOptions = signal(['Option 1']);
  protected readonly firstOption = viewChild.required<
    ElementRef<HTMLLIElement>
  >(
    'firstOption'
  );

  ngAfterViewInit() {
    if (typeof window !== 'undefined') {
      this.firstOption().nativeElement.focus();
    }
  }
}

import type { WritableSignal } from '@angular/core';
import {
  Component,
  inject,
  Pipe,
  Service,
  signal
} from '@angular/core';

import { createUniqueId, randomInt } from '../util/random-things';

@Service()
class DemoService {
  demoData = new Map<string, WritableSignal<string | undefined>>();

  getDemoData = (key: string) => {
    if (!this.demoData.has(key)) {
      const demoSig: WritableSignal<string | undefined> = signal(undefined);
      this.demoData.set(key, demoSig);
      const wait = 3 + randomInt(7);
      setTimeout(() => {
        demoSig.set(`Demo data for ${key}, after ${wait} seconds`);
      }, wait * 1000);
    }
    return this.demoData.get(key)!.asReadonly();
  };
}

@Pipe({
  name: 'demo',
  pure: false
})
class DemoPipe {
  dd = inject(DemoService);

  transform(value: string | undefined): string {
    if (value === undefined) {
      return 'init...';
    }
    return this.dd.getDemoData(value)() ?? 'loading...';
  }
}

@Component({
  selector: 'se-signals-n-pipes',
  imports: [DemoPipe],
  template: `
    <main>
      <h1>Signals and Pipes</h1>
      <ul>
        @for (id of ids; track id) {
          <li>
            <code>{{ $index }}</code>
            <span>{{ id | demo }}</span>
          </li>
        }
      </ul>
    </main>
  `,
  styleUrl: './signals-n-pipes.component.css',
})
export class SignalsAndPipesComponent {
  ids = Array.from({ length: 10 }, () => createUniqueId());
}

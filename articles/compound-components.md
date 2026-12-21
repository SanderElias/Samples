# Compound interest

No, this isn't a personal finance lecture telling you to skip your morning coffee and retire at 42. (Although if your UI components keep accruing inputs at 20% a sprint, you _are_ heading straight for technical bankruptcy.)

This is about **compound components** in Angular — the clean escape hatch when a genuinely reusable widget is about to outgrow its input budget and mutate into a Swiss Army knife.

Across [Code/Style guidelines](/blog/code-guidish), [the Why-Files](/blog/code-guidish-why), and [Dumb and dumber](/blog/dumb-and-dumber), I keep waving my hands and saying _"when a reusable widget grows past 6-7 inputs/outputs, switch to compound components."_ Time to stop waving and actually show how to build them cleanly in Angular.

<!-- TODO: Brief intro paragraph setting up the core promise of the article (why composition beats config flags, and what Angular gives us out of the box). -->

## When to go compound (and when not to)

Before reaching for a new pattern, let's draw the line clearly.

- **Feature components (90% of your app):** Don't build compound components here — inject a feature or scoped service instead (see [Dumb and dumber](/blog/dumb-and-dumber) and [Stating the state of state](/blog/state-of-state)).
- **Simple, stable leaf widgets (3-5 inputs/outputs, or 6-7 if genuinely stable):** Keep them as plain leaf components. No need to over-engineer a date badge or a button (see [Dry kiss Yagni ASAP.](/blog/dry-kiss) and [use the platform](/blog/use-the-platform)).
- **The inflection point:** The moment you see extra modes, custom headers/footers, custom actions, or layout variants creeping in — where you _know_ input #8, #9, and #10 are coming next sprint — **go compound**.

> [!TIP] Compound components are overkill for a simple leaf widget, and a lifesaver the moment a component starts turning into a Swiss Army knife.

<!-- TODO: Expand with a quick rule-of-thumb checklist for spotting a Swiss-Army-knife widget early. -->

## First, how _not_ to do it (the old-and-wrong way)

I dug through my own Samples repo while preparing this article and found two relics worth holding up as a cautionary tale. One is a 2021 composable panel sample (`/pannel`) that reaches straight into `shadowRoot` and mutates DOM nodes by hand. The other is a tiny experiment (`/signalInputMusings`) where a modifier directive injects its host component and rewrites its inputs:

```ts
// Old-and-wrong: a directive reaching in and mutating host @Input() properties
@Component({
  selector: 'pretty-text',
  template: `<ng-content />`,
  host: {
    '[style.backgroundColor]': 'bg',
    '[style.color]': 'color'
  }
})
class PrettyTextComponent {
  @Input() color = 'white';
  @Input() bg = 'red';
}

@Directive({
  selector: 'pretty-text[reversed]'
})
class PrettyReversedDirective {
  pt = inject(PrettyTextComponent);

  ngOnInit() {
    const tmp = this.pt.bg;
    this.pt.bg = this.pt.color;
    this.pt.color = tmp;
  }
}
```

```html
<pretty-text>test</pretty-text>
<pretty-text reversed>test</pretty-text>
```

At first glance that looks clever. Look a little closer, and it falls apart fast:

- **Signal `input()` is read-only by design.** Convert `color` and `bg` to modern signal inputs (`input('white')`), and `this.pt.bg = ...` doesn't even compile anymore. Angular is doing you a favor here — inputs belong to the caller, not to a sibling directive sneaking in through the side door.
- **Lifecycle timing and stale updates.** Swapping values once in `ngOnInit` silently breaks the moment `[color]` or `[bg]` changes dynamically later (or toggles `reversed` off).
- **Hidden state ownership.** Who owns `bg` now — the parent template binding, the host component, or the directive? Good luck debugging that six months from now.
- **Host DOM poking is even worse.** Reaching into `ElementRef` / `shadowRoot` to append buttons or toggle classes (like my old `/pannel` sample did) breaks encapsulation, fights change detection, and trips over SSR.

<!-- TODO: Flesh out this section and link directly to the `/signalInputMusings` (and optionally `/pannel`) demo in the repo. -->

So if sibling directives shouldn't mutate a host's inputs or poke at its DOM, how _do_ closely-knit parts coordinate in modern Angular?

## The three building blocks of compound components in Angular

Angular already has everything you need — no clever hacks required.

### 1. Content projection (`ng-content` and named slots)

<!-- TODO: Explain how `ng-content` (including multi-slot `select="..."` and default fallback content) flips control back to the consumer: instead of `[headerText]`, `[headerIcon]`, `[showClose]`, `[footerActions]`, the consumer projects the exact markup they need. -->

- Default slot (`<ng-content />`) for primary content.
- Named slots (`<ng-content select="[panelHeader]" />`, `<ng-content select="[panelFooter]" />`) for optional regions.
- Native fallback content inside `<ng-content>...</ng-content>` when a slot is omitted.
- Why this immediately kills half your boolean and string inputs.

### 2. Composable directives and `hostDirectives`

<!-- TODO: Show how to give each behavior a tiny, focused directive API (1-2 inputs/outputs) instead of piling options onto one component class. -->

- Attribute directives that attach opt-in behavior cleanly without mutating host inputs.
- Using `hostDirectives` to compose reusable behaviors (focus, dismiss, keyboard nav, styling state) while forwarding only the inputs/outputs you intentionally expose.
- Briefly point to Angular Aria (`/ngAria`, e.g. `ngListbox` + `ngOption`) as a real-world example of headless compound directives.

### 3. A tiny component-scoped DI service

<!-- TODO: Show how closely-knit parts coordinate state via a component-scoped signal service without prop-drilling — tying back to `/blog/angular-signals-www` and `/blog/dumb-and-dumber`. -->

When parts of a compound widget need to share state (which step is active, which panel is expanded, whether a group is disabled), give _that widget_ its own tiny component-scoped store:

```ts
// Not a global singleton (use `@Injectable()` without `providedIn` before Angular 22)
@Service({ autoProvided: false })
export class StepStore {
  // TODO: minimal signal-based store (selected id, register/unregister, readonly signals + explicit methods)
}
```

- Provide it on the root container (`providers: [StepStore]`), so each instance of the compound component gets its own isolated state and cleans up automatically on destroy.
- Sub-parts (`<se-step>`, trigger directives, panels) inject `StepStore` directly — zero prop-drilling, zero input mutation.
- Reference (or modernize) the existing `/stepper` sample (`src/app/stepper/`) as a concrete repo example, including how `model()` / `linkedSignal()` bridges external two-way bindings cleanly without `effect` gymnastics.

> [!NOTE] Notice the symmetry with [Dumb and dumber](/blog/dumb-and-dumber): feature components inject a feature-scoped store; compound UI primitives get their own private, component-scoped store. Neither couples a generic widget to an unrelated app store.

## Before and after: taming a Swiss-Army-knife widget

<!-- TODO: Pick one concrete widget (e.g., a modernized Panel/Card or Stepper/Accordion) and build a live sample in the repo to back this section. -->

### Before: 10+ inputs and growing

```html
<!-- TODO: Replace with the concrete bloated widget example -->
<app-panel
  title="Account settings"
  subtitle="Manage your profile"
  headerIcon="user"
  [closable]="true"
  [collapsible]="true"
  [collapsed]="isCollapsed()"
  footerText="Last saved 2m ago"
  primaryActionLabel="Save"
  secondaryActionLabel="Cancel"
  variant="elevated"
  (closed)="onClose()"
  (collapsedChange)="isCollapsed.set($event)"
  (primaryAction)="save()"
  (secondaryAction)="cancel()"
>
  ...
</app-panel>
```

- Why every new design tweak ("can the header have a badge?", "can we put two buttons in the footer?") forces yet another input and yet another `@if` branch inside the widget.

### After: clean compound composition

```html
<!-- TODO: Replace with the matching compound version (named slots + focused directives/parts + scoped store) -->
<se-panel [(collapsed)]="isCollapsed">
  <se-panel-header>
    <!-- custom icon, title, badge, collapse toggle, close button -->
  </se-panel-header>

  <!-- main projected body -->

  <se-panel-footer>
    <!-- whatever status text and actions this screen actually needs -->
  </se-panel-footer>
</se-panel>
```

- Walk through the resulting API surface of each piece (each staying comfortably under the 3-5 input/output trigger).
- Highlight how the consumer controls layout and content while the compound widget owns coordination, accessibility, and structure.

## Gotchas and trade-offs

<!-- TODO: Keep it honest — compound components aren't free. Cover a few real-world pitfalls. -->

- **Discoverability & imports:** Exporting a `const` tuple (e.g., `export const panelParts = [...] as const`) or barrel so consumers don't have to guess which 5 directives belong together.
- **Missing parent guards:** Using `inject(StepStore, { optional: true })` with a clear developer error when a sub-part is dropped outside its host container (like `HighLightTDComponent` in `/crudStuff`).
- **Don't over-abstract too early:** If you only have 4 inputs and no variants on the horizon, stop and ship the leaf component.

## Conclusion

Compound components aren't magic, and they aren't a rule you have to apply everywhere. They are simply what happens when you combine three features Angular has been great at for years: content projection, focused directives, and hierarchical dependency injection with signals.

<!-- TODO: 1-2 tight recap sentences linking back to Code/Style guidelines and Dumb and dumber. -->

Stop letting complexity compound inside one Swiss-Army-knife widget. Break it into pieces that work together, and collect the **compound interest** instead.

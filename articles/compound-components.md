# Compound interest

No, this isn't a personal finance lecture telling you to skip your morning coffee and retire at 42. (Although if your UI components keep accruing inputs at 20% a sprint, you _are_ heading straight for technical bankruptcy.)

This is about **compound components** in Angular — the clean escape hatch when a genuinely reusable widget is about to outgrow its input budget and mutate into a Swiss Army knife.

In [the Why-Files](/blog/code-guidish-why) I keep waving my hands and saying _"when a reusable widget grows past 6-7 inputs/outputs, switch to compound components."_ Time to stop waving and show how to actually build them cleanly in modern Angular — without prop-drilling, without class inheritance, and without clever-but-broken directive hacks.

## When to go compound (and when not to)

Before reaching for a new pattern, let's draw the line clearly. Most components in your app should _not_ be compound components.

- **Feature components (90% of your app):** Don't turn an `OrderSummary` or `UserProfileCard` into a compound widget. It belongs to a feature — inject a feature or scoped service instead and keep the components thin (see [Dumb and dumber](/blog/dumb-and-dumber)).
- **Simple, stable leaf widgets (3-5 inputs/outputs, or 6-7 if genuinely stable):** A badge, a tag input, a compact date display — keep it as a single component with clean inputs and outputs. (And before building even that, check if you can just [use the platform](/blog/use-the-platform) with `<details>`, `<dialog>`, or `popover`.)
- **The inflection point:** You are building a genuinely reusable UI primitive — a panel, stepper, accordion, tabs, dialog, or menu — and you can already feel extra modes, custom headers, custom actions, and layout variants knocking at the door. The moment you know input #8, #9, and #10 are coming next sprint, **go compound**.

Here is the quick smell test I use: if your template starts filling up with `show*` booleans (`showHeader`, `showClose`, `showFooter`), `*Icon` strings, and `*Label` overrides, you are no longer configuring a widget — you are reinventing HTML through component inputs.

> [!TIP] Compound components are overkill for a simple leaf widget, and a lifesaver the moment a component starts turning into a Swiss Army knife.

## First, how _not_ to do it (the old-and-wrong way)

While preparing this article, I dug through my own Samples repo to see what I had already built. I found two relics worth holding up as cautionary tales.

One is a 2021 composable panel experiment (`/pannel`) where attribute directives reach straight into `shadowRoot` and append buttons or toggle classes by hand. It still limps along, in a very 2021 way. The other is a tiny experiment (`/signalInputMusings`) where a modifier directive injects its host component and rewrites its inputs:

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

At first glance that looks tidy — drop `reversed` onto `<pretty-text>` and the colors flip, without adding a `[reversed]` input to the base component! Look a little closer, and it falls apart fast:

- **Signal `input()` is read-only by design.** Convert `color` and `bg` to modern signal inputs (`input('white')`), and `this.pt.bg = ...` doesn't even compile anymore. Angular is doing you a favor here: inputs belong to the caller, not to a sibling directive sneaking in through the side door.
- **Lifecycle timing and stale updates.** Swapping values once inside `ngOnInit` silently breaks the moment `[color]` or `[bg]` changes dynamically later. You now have a "works in the demo, breaks in production" bug.
- **Unclear state ownership.** Who owns `bg` now — the parent template binding, `PrettyTextComponent`, or `PrettyReversedDirective`? Add a second modifier directive and you have a silent race condition depending on declaration order.
- **Host DOM poking is even worse.** Reaching into `ElementRef` or `shadowRoot` to append elements and flip classes (like my old `/pannel` sample did) breaks encapsulation, fights change detection, and trips over SSR.

So if sibling directives shouldn't mutate a host's inputs or poke at its DOM, how _do_ closely-knit parts compose cleanly in modern Angular?

## The three building blocks of compound components

Angular already gives us everything we need out of the box. You just combine three features it has been great at for years.

### 1. Content projection (`ng-content`, named slots, and fallbacks)

The fastest way to cut a widget's input count in half is to stop trying to render every piece of content through string and boolean inputs. Hand the layout slots back to the caller with `ng-content`:

```html
<section class="panel">
  <header>
    <ng-content select="[panelHeader]" />
  </header>

  <div class="body">
    <ng-content>
      <p class="empty">Nothing to show yet.</p>
    </ng-content>
  </div>

  <footer>
    <ng-content select="[panelFooter]" />
  </footer>
</section>
```

Three small details make this shine:

- **Default slot (`<ng-content />`)** takes the main body with zero wrapper boilerplate.
- **Named slots (`select="[panelHeader]"`, `select="[panelFooter]"`)** let the caller pass an icon, a badge, a status timestamp, or three action buttons — without the panel needing a single input to know about any of them.
- **Native fallback content** inside `<ng-content>...</ng-content>` renders automatically when the caller leaves a slot empty. And for optional regions like `<header>` or `<footer>`, a one-liner of plain CSS (`header:empty, footer:empty { display: none; }`) hides unused chrome with zero `[showHeader]` / `[showFooter]` booleans.

### 2. Composable directives and `hostDirectives`

Content projection handles _what_ gets rendered. Directives handle _behavior_ — each owning a tiny, focused API (often zero inputs at all).

There are two flavors that pair well here:

1. **Opt-in child directives** that the caller attaches directly to native elements inside the projected slots — for example `<button type="button" panelToggle>` or `<button type="button" panelClose>`. The caller keeps full control over the button's markup, icon, and styling, while the directive wires up the behavior and ARIA attributes via `host`.
2. **`hostDirectives`** when you want to compose reusable behaviors onto a component class without reaching for inheritance:

```ts
@Directive({
  host: {
    '(keydown.escape)': 'dismissed.emit()'
  }
})
export class DismissOnEscape {
  readonly dismissed = output<void>();
}

@Component({
  selector: 'se-drawer',
  hostDirectives: [
    {
      directive: DismissOnEscape,
      outputs: ['dismissed: escapeClosed']
    }
  ],
  template: `<ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Drawer {}
```

Notice that `hostDirectives` makes the public API explicit: nothing leaks out unless you list it in `inputs` or `outputs`, and you can alias names to fit the host component cleanly.

If you want to see directive-driven compound components taken all the way to headless accessibility, look at **Angular Aria** (`@angular/aria`, e.g. `ngListbox` paired with `ngOption` in `/ngAria`). It leaves 100% of the HTML and CSS to you and wires up keyboard navigation, focus, and ARIA state purely through composable directives. (That one is big enough to deserve its own dedicated article — coming soon.)

### 3. A tiny component-scoped DI service

So far we have slots and directives, and we haven't mutated a single host input. Now comes the glue that makes compound components feel effortless in Angular: **a component-scoped service**.

When closely-knit parts need to coordinate state — which step is active, whether a panel is collapsed, whether the group is disabled — give _that widget_ its own tiny store:

```ts
// Not a global singleton (use `@Injectable()` without `providedIn` before Angular 22)
@Service({ autoProvided: false })
export class PanelStore {
  #collapsed: WritableSignal<boolean> = signal(false);
  readonly #dismissed = signal(false);
  #onDismiss?: () => void;

  readonly collapsed = computed(() => this.#collapsed());
  readonly dismissed = this.#dismissed.asReadonly();

  /** Lets the host plug its `model()` directly in — single source of truth, no effect sync loops. */
  connect(collapsed: WritableSignal<boolean>, onDismiss: () => void) {
    this.#collapsed = collapsed;
    this.#onDismiss = onDismiss;
  }

  toggle() {
    this.#collapsed.update(value => !value);
  }

  dismiss() {
    this.#dismissed.set(true);
    this.#onDismiss?.();
  }
}
```

Then provide `PanelStore` in the `providers` array of the root container component (`providers: [PanelStore]`). Because `autoProvided: false` keeps it out of the root injector:

- Every `<se-panel>` on the page gets its own isolated `PanelStore` instance.
- Two panels rendered side by side never step on each other.
- Angular destroys the store automatically when the panel leaves the view.
- Sub-parts inject `PanelStore` directly and talk through readonly signals and explicit methods — no prop-drilling, no mutating host inputs, and no `effect()` ping-pong to keep a `model()` in sync.

You can see this same pattern for multi-item coordination in this repo's `/stepper` sample (`src/app/stepper/`), where `<se-steps>` provides a scoped `StepDataService` and each projected `<se-step>` registers itself into it.

> [!NOTE] Notice the symmetry: feature components inject a feature-scoped store; compound UI primitives get their own private, component-scoped store. Neither couples a generic widget to an unrelated app store.

## Before and after: taming a Swiss-Army-knife widget

Let's put all three building blocks together on a classic offender: the "configurable panel" that started with two inputs and quietly grew to fourteen.

### Before: 14 inputs/outputs and growing

```html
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
  <user-settings-form />
</app-panel>
```

You already know what happens next sprint. Design asks: _"Can we put a status badge next to the title? And on this one screen, can the footer have a third link on the left and a disabled Save button while the form is invalid?"_

With a monolithic widget, every small UI tweak turns into another input, another output, and another `@if` branch inside `<app-panel>`.

### After: clean compound composition

Now compare the compound version backed by `PanelStore` above:

```ts
@Component({
  selector: 'se-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PanelStore],
  template: `
    @if (!store.dismissed()) {
      <section class="panel">
        <header><ng-content select="[panelHeader]" /></header>
        @if (!collapsed()) {
          <div class="body"><ng-content /></div>
        }
        <footer><ng-content select="[panelFooter]" /></footer>
      </section>
    }
  `
})
export class Panel {
  protected readonly store = inject(PanelStore);
  readonly collapsed = model(false);
  readonly closed = output<void>();

  constructor() {
    this.store.connect(this.collapsed, () => this.closed.emit());
  }
}

@Directive({
  selector: 'button[panelToggle]',
  host: {
    '[attr.aria-expanded]': '!store.collapsed()',
    '(click)': 'store.toggle()'
  }
})
export class PanelToggle {
  protected readonly store = inject(PanelStore);
}

@Directive({
  selector: 'button[panelClose]',
  host: {
    '(click)': 'store.dismiss()'
  }
})
export class PanelClose {
  protected readonly store = inject(PanelStore);
}

export const panelParts = [Panel, PanelToggle, PanelClose] as const;
```

And here is what the caller writes:

```html
<se-panel [(collapsed)]="isCollapsed" (closed)="onClose()">
  <div panelHeader>
    <h2>Account settings</h2>
    <span class="badge">Beta</span>
    <button type="button" panelToggle>
      {{ isCollapsed() ? 'Expand' : 'Collapse' }}
    </button>
    <button type="button" panelClose aria-label="Close panel">×</button>
  </div>

  <user-settings-form />

  <div panelFooter>
    <span>Last saved 2m ago</span>
    <button type="button" (click)="cancel()">Cancel</button>
    <button type="button" [disabled]="formInvalid()" (click)="save()">Save</button>
  </div>
</se-panel>
```

Look at the API surface of each piece now:

- `Panel`: **2** (`collapsed` model, `closed` output).
- `PanelToggle`: **0** inputs/outputs — and it sets `aria-expanded` for free.
- `PanelClose`: **0** inputs/outputs.

Need a badge in the header? Drop a `<span>` in. Need to disable Save when the form is invalid? Bind `[disabled]` directly on the button you already own. No new inputs on `Panel`, no `@if` soup inside it, and every single piece stays tiny and obvious.

## Gotchas and trade-offs

Compound components aren't free. Keep a few practical rough edges in mind:

- **Import ergonomics:** Nobody enjoys importing five separate symbols into a component's `imports` array just to render a panel. Export a `const` tuple (`export const panelParts = [Panel, PanelToggle, PanelClose] as const;`) so consumers can import `panelParts` in one shot.
- **Missing-parent errors:** If someone drops `<button panelToggle>` outside a `<se-panel>`, Angular's default `NullInjectorError` is clear enough for veterans and cryptic for everyone else. A tiny helper or `inject(PanelStore, { optional: true })` with a human-readable error message saves debugging time (you can see that pattern in `HighLightTDComponent` under `/crudStuff`).
- **Styling across projected boundaries:** Remember that projected content is styled by the _caller's_ component styles, not the host's encapsulated stylesheet. Expose CSS custom properties (`--panel-gap`, `--panel-padding`) on `:host` for layout and theming instead of reaching for `::ng-deep`.
- **Don't over-abstract too early:** A compound widget makes consumers write slightly more template markup than a one-liner `<app-badge label="New" />`. If a widget only has 4 inputs and no variants on the horizon, ship the leaf component and move on.

## Conclusion

Compound components aren't magic, and they aren't a rule you need to force onto every corner of your codebase. Keep feature components thin with feature services, keep simple leaf widgets simple, and reach for compound components when a genuinely reusable widget starts accumulating flags and layout variants.

Angular already hands you the three pieces you need: `ng-content` slots for structure, focused directives and `hostDirectives` for behavior, and component-scoped DI with signals for coordination.

Stop letting complexity compound inside one Swiss-Army-knife widget. Break it into pieces that work together, and collect the **compound interest** instead.

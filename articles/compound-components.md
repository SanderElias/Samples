# Compound interest

No, this isn't a personal finance lecture telling you to skip your morning coffee and retire at 42. (Although if your UI components keep accruing inputs at 20% a sprint, you _are_ heading straight for technical bankruptcy.)

This is about **compound components** in Angular: the clean escape hatch when a genuinely reusable widget is about to outgrow its input budget and mutate into a Swiss Army knife.

In [the Why-Files](/blog/code-guidish-why) I keep waving my hands and saying _"when a reusable widget grows past 6-7 inputs/outputs, switch to compound components."_ Time to stop waving and show how to actually build them cleanly in modern Angular, without prop-drilling, without class inheritance, and without clever-but-broken directive hacks.

## When to go compound (and when not to)

Before reaching for a new pattern, let's draw the line clearly. Most components in your app should _not_ be compound components.

- **Feature components (90% of your app):** Don't turn an `OrderSummary` or `UserProfileCard` into a compound widget. It belongs to a feature, so inject a feature or scoped service instead and keep the components thin (see [Dumb and dumber](/blog/dumb-and-dumber)).
- **Simple, stable leaf widgets (3-5 inputs/outputs, or 6-7 if genuinely stable):** A badge, a tag input, or a compact date display should stay a single component with clean inputs and outputs. (And before building even that, check if you can just [use the platform](/blog/use-the-platform) with `<details>`, `<dialog>`, or `popover`.)
- **The inflection point:** You are building a genuinely reusable UI primitive that's _not_ already provided by the platform. You are already using slots, but can already feel extra modes, custom headers, custom actions, and layout variants knocking at the door. The moment you know input #8, #9, and #10 are coming next sprint, **go compound**.

Here is the quick smell test I use: your inputs are suddenly catering to more than one variant. You're adding `show*` or `color*` inputs, a `headerMode`, or things like `headerLabel` and `footerLabel`. Congratulations, you are no longer configuring a widget. You are reinventing HTML through component inputs.

> [!TIP] Compound components are overkill for a simple leaf widget, and a lifesaver the moment a component starts turning into a Swiss Army knife. A Swiss Army knife is a multi-tool. It works _okayish_, but you would rather have a dedicated tool for the job.

## First, how _not_ to do it (the old-and-wrong way)

While preparing this article, I dug through my own Samples repo to see what I had already built. I found two relics worth holding up as cautionary tales.

One is a 2021 composable panel experiment, [/pannel](/pannel) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/pannel-stuff)), where attribute directives reach straight into `shadowRoot` and append buttons or toggle classes by hand. It still limps along, in a very 2021 way. The other is a tiny experiment, [/signalInputMusings](/signalInputMusings) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/signal-input-musings)), where a modifier directive injects its host component and rewrites its inputs:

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

At first glance that looks tidy: drop `reversed` onto `<pretty-text>` and the colors flip, without adding a `[reversed]` input to the base component! Look a little closer, and it falls apart fast:

- **Signal `input()` is read-only by design.** Convert `color` and `bg` to modern signal inputs (`input('white')`), and `this.pt.bg = ...` doesn't even compile anymore. Angular is doing you a favor here: inputs belong to the caller, not to a sibling directive sneaking in through the side door.
- **Lifecycle timing and stale updates.** Swapping values once inside `ngOnInit` silently breaks the moment `[color]` or `[bg]` changes dynamically later. You now have a "works in the demo, breaks in production" bug.
- **Unclear state ownership.** Who owns `bg` now: the parent template binding, `PrettyTextComponent`, or `PrettyReversedDirective`? Add a second modifier directive and you have a silent race condition depending on declaration order.
- **Host DOM poking is even worse.** Reaching into `ElementRef` or `shadowRoot` to append elements and flip classes (like my old `/pannel` sample did) breaks encapsulation, fights change detection, and trips over SSR. (yeah, not in the above sample...) Also, there are legit reasons to reach into the DOM, but that's out of scope for this article.

So if sibling directives shouldn't mutate a host's inputs or poke at its DOM, how _do_ closely-knit parts compose cleanly in modern Angular?

## The three building blocks of compound components

Angular already gives us everything we need out of the box. You just combine three features it has been great at for years.

> [!TIP] The examples below target **Angular 22**, where `@Service({ autoProvided: false })` marks a non-global, component-scoped service. Still on an earlier version? Swap it with `@Injectable()`.

### 1. Content projection (`ng-content`, named slots, and fallbacks)

The fastest way to cut a widget's input count in half is to stop trying to render every piece of content through string and boolean inputs. Hand the layout slots back to the caller with `ng-content`:

```html
<section class="panel">
  <ng-content select="header" />

  <ng-content>
    <p class="empty">Nothing to show yet.</p>
  </ng-content>

  <ng-content select="footer" />
</section>
```

Three small details make this shine:

- **Semantic slots (`select="header"`, `select="footer"`) + a default slot (`<ng-content>`)** let the caller pass plain HTML (an icon, a badge, a status timestamp, or action buttons) without the panel needing a single input to know about any of them. (And leaving the body as the default slot keeps you from putting duplicate `<main>` landmarks on the page.)
- **Optional by default:** omit `<header>` or `<footer>` and nothing is rendered at all, with zero `[showHeader]` / `[showFooter]` booleans and no empty wrapper elements to hide.
- **Native fallback content** inside `<ng-content>...</ng-content>` renders automatically when the caller leaves the default slot empty.

This is how one would use this:

```html
<se-panel>
  <header>Header content <badge>{{ count() }}</badge></header>
  <p>Main content</p>
  <footer><sub>Footer content</sub></footer>
</se-panel>
```

Notice that my panel component doesn't know anything about a count badge? Or a sub-footer? It doesn't need to. The caller decides what goes in the header and footer.

> [!NOTE] **Advanced: when the widget owns the loop.** `ng-content` is _the_ solution when you have a known number of slots with clear semantics. Keep it sane; the max 3-5 rule works here too. Sometimes, though, you have things to loop over, like a list of recommendations or items inside a menu. For cases like that, Angular gives you `ngTemplateOutlet`, which lets the caller pass an `<ng-template>` into the widget's template. Just be aware that owning the loop adds complexity you'll have to deal with, so first consider an API that hands that loop back to the caller. Personally, when I feel I need to own a loop, I step back and redesign the API at hand. While I did build things that used it, all of those have been refactored so the caller owns the loop. In the end, that meant less complexity on _both_ sides.

### 2. Opt-in child components and directives

Content projection handles _what_ gets rendered. Small components and directives handle _behavior_, each owning a tiny, focused API (often zero inputs at all).

Attach small components or directives directly to native elements inside your template. The caller keeps full control over the HTML and styling, while each piece adds one focused behavior (here, both inject a tiny `SortService` that we'll wire up in building block #3):

```ts
@Component({
  selector: 'th[sortOn]',
  template: `
    <button type="button" (click)="toggle(sortOn())">
      <ng-content />
      @if (activeColumn() === sortOn()) {
        {{ sortService.dir() === 'asc' ? '↓' : '↑' }}
      }
    </button>
  `,
  host: {
    '[attr.aria-sort]': 'ariaSort()'
  }
})
export class SortHeader {
  sortService = inject(SortService);
  activeColumn = this.sortService.column;
  toggle = this.sortService.toggle;
  sortOn = input.required<string>();
  ariaSort = computed(() => {
    if (this.activeColumn() !== this.sortOn()) return 'none';
    return this.sortService.dir() === 'asc' ? 'ascending' : 'descending';
  });
}

@Directive({
  selector: 'td[sortCol]',
  host: {
    '[class.active]': 'activeColumn() === sortCol()'
  }
})
export class ActiveCell {
  activeColumn = inject(SortService).column;
  sortCol = input.required<string>();
}
```

> [!NOTE] Did you notice the selectors (`th[sortOn]`, `td[sortCol]`)? Yes, that bends the usual custom-element convention, and on purpose. HTML tables have strict rules about which tags are allowed inside `<tr>`, so a custom tag would break the table structure. Every Angular component has a host element anyway; using an attribute selector lets the native `<th>` or `<td>` _be_ that host instead of adding another layer of wrappers.

If you want to see directive-driven compound components taken all the way to headless accessibility, look at **Angular Aria** (`@angular/aria`), like `ngListbox` paired with `ngOption` in [/ngAria](/ngAria) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/ngAria)). It leaves 100% of the HTML and CSS to you and wires up keyboard navigation, focus, and ARIA state purely through composable directives. (ngAria is big enough to deserve its own dedicated article. I'll work on that.)

### 3. A tiny component-scoped DI service

So far we have slots and opt-in directives, and we haven't mutated a single host input. The glue that ties them together without prop-drilling is a small, component-scoped service.

Here is `SortService`, paired with a feature component (`DemoTable`) that _consumes_ the reusable compound trio (`SortHeader` + `ActiveCell` + `SortService`):

```ts
@Service({ autoProvided: false })
export class SortService<T extends string = string> {
  readonly #column = signal<T | ''>('');
  readonly #dir = signal<'asc' | 'desc'>('asc');

  readonly column = this.#column.asReadonly();
  readonly dir = this.#dir.asReadonly();

  toggle = (col: T) => {
    this.#dir.set(this.#column() === col && this.#dir() === 'asc' ? 'desc' : 'asc');
    this.#column.set(col);
  };
}

@Component({
  selector: 'demo-table',
  providers: [DemoDataStore, SortService],
  imports: [SortHeader, ActiveCell],
  template: `
    <table>
      <thead>
        <tr>
          @for (col of columns; track col.key) {
            <th [sortOn]="col.key">{{ col.label }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (user of users(); track user.id) {
          <tr>
            <td sortCol="name">{{ user.name }}</td>
            <td sortCol="age">{{ user.age }}</td>
            <td sortCol="email">{{ user.email }}</td>
          </tr>
        }
      </tbody>
    </table>
  `
})
export class DemoTable {
  dds = inject(DemoDataStore);
  columns = this.dds.columns;
  users = this.dds.users;
}

@Service({ autoProvided: false })
class DemoDataStore {
  sortService = inject<SortService<keyof User>>(SortService);
  columns = [
    { key: 'name', label: 'Name' },
    { key: 'age', label: 'Age' },
    { key: 'email', label: 'Email' }
  ] as const;

  #users: Signal<User[]> = inject(UserService).users;
  users = computed(() => {
    const col = this.sortService.column();
    if (!col) return this.#users();
    const dir = this.sortService.dir() === 'asc' ? 1 : -1;
    return this.#users().toSorted((a, b) =>
      a[col] < b[col] ? -dir : a[col] > b[col] ? dir : 0
    );
  });
}
```

`DemoTable` itself is just a thin feature component, while `SortHeader`, `ActiveCell`, and `SortService` form a tiny reusable compound trio you can drop into any table. Because `DemoTable` provides both `DemoDataStore` and `SortService`, all state stays neatly scoped to that table: `SortHeader` calls `toggle()`, `ActiveCell` highlights the sorted column, and `DemoDataStore` re-sorts through `computed()`. Two tables on the same page? Completely isolated. No mega-table wrapper required.

> [!NOTE] Notice the symmetry: feature components inject a feature-scoped store; compound UI primitives get their own private, component-scoped store. Neither couples a generic widget to an unrelated app store.

### Bonus: composing onto the host with `hostDirectives`

Use `hostDirectives` when you want to compose reusable behaviors onto a component class without reaching for inheritance. For example, extracting the `ResizeObserver` logic from my [/resizePanel](/resizePanel) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/resizable-panels)) sample into a standalone `TrackSize` directive:

```ts
@Directive()
export class TrackSize {
  #elm = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  #destroyRef = inject(DestroyRef);
  readonly resized = output<{ width: number; height: number }>();

  constructor() {
    afterNextRender(() => {
      const obs = new ResizeObserver(([entry]) => {
        const { inlineSize, blockSize } = entry.borderBoxSize[0];
        this.#elm.style.setProperty('--el-width', `${inlineSize}px`);
        this.#elm.style.setProperty('--el-height', `${blockSize}px`);
        this.resized.emit({ width: inlineSize, height: blockSize });
      });
      obs.observe(this.#elm);
      this.#destroyRef.onDestroy(() => obs.disconnect());
    });
  }
}

@Component({
  selector: 'se-resizable-panel',
  hostDirectives: [
    {
      directive: TrackSize,
      outputs: ['resized: panelResized']
    }
  ],
  template: `<ng-content />`
})
export class ResizablePanel {}
```

Notice that `hostDirectives` makes the public API explicit: nothing leaks out unless you list it in `inputs` or `outputs`, and you can alias names to fit the host component cleanly. And any other component (a chart, a card, a sidebar) can reuse `TrackSize` the exact same way without inheriting from a shared base class. Also, it sets CSS custom properties on the host element, which means you can use them directly in the CSS, and also in any child in that part of the DOM tree. So styles can still be applied to the child elements, but through the host. Pretty neat, right? In a compound widget, `hostDirectives` is how you attach shared behaviors (like size tracking, focus management, or keyboard dismissal) onto a host or its sub-parts without dragging inheritance into the picture.

## Before and after: taming a Swiss-Army-knife widget

Let's put the three building blocks together on a classic offender: the "configurable panel" that started with two inputs and quietly grew to fourteen.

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

Now compare the compound version backed by a tiny component-scoped `PanelStore`:

```ts
@Service({ autoProvided: false })
export class PanelStore {
  #collapsed: WritableSignal<boolean> = signal(false);
  #onDismiss?: () => void;

  readonly collapsed = computed(() => this.#collapsed());

  connect(collapsed: WritableSignal<boolean>, onDismiss: () => void) {
    this.#collapsed = collapsed;
    this.#onDismiss = onDismiss;
  }

  toggle = () => this.#collapsed.update(v => !v);
  dismiss = () => this.#onDismiss?.();
}

@Component({
  selector: 'se-panel',
  providers: [PanelStore],
  template: `
    <section class="panel">
      <ng-content select="header" />
      <div class="body" [hidden]="collapsed()">
        <ng-content />
      </div>
      <ng-content select="footer" />
    </section>
  `
})
export class Panel {
  readonly #store = inject(PanelStore);
  readonly collapsed = model(false);
  readonly closed = output<void>();

  constructor() {
    this.#store.connect(this.collapsed, () => this.closed.emit());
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

Why put `PanelStore` in between instead of having `PanelToggle` and `PanelClose` call `inject(Panel)` directly? Keeping a tiny store avoids circular imports once the pieces live in separate files, and lets you unit-test each directive against a trivial fake store without mounting `Panel`.

And here is what the caller writes:

```html
<se-panel class="elevated" [(collapsed)]="isCollapsed" (closed)="onClose()">
  <header>
    <h2>Account settings</h2>
    <span class="badge">Beta</span>
    <button type="button" panelToggle>
      {{ isCollapsed() ? 'Expand' : 'Collapse' }}
    </button>
    <button type="button" panelClose aria-label="Close panel">×</button>
  </header>

  <user-settings-form />

  <footer>
    <span>Last saved 2m ago</span>
    <button type="button" (click)="cancel()">Cancel</button>
    <button type="button" [disabled]="formInvalid()" (click)="save()">Save</button>
  </footer>
</se-panel>
```

Look at the API surface of each piece now:

- `Panel`: **2** (`collapsed` model, `closed` output).
- `PanelToggle`: **0** inputs/outputs, and it sets `aria-expanded` for free.
- `PanelClose`: **0** inputs/outputs.

Need a badge in the header? Drop a `<span>` in. Need to disable Save when the form is invalid? Bind `[disabled]` directly on the button you already own. And because the body uses `[hidden]` instead of `@if` around `<ng-content />`, toggling the panel keeps `<user-settings-form />` intact without detaching DOM nodes, while `(closed)` lets the caller remove `<se-panel>` with `@if` when it actually wants the form destroyed. No new inputs on `Panel`, no `@if` soup inside it, and every single piece stays tiny and obvious.

## Gotchas and trade-offs

Compound components aren't free. Keep a few practical rough edges in mind:

- **Import ergonomics:** Nobody enjoys importing five separate symbols into a component's `imports` array just to render a panel. Export a `const` tuple (`export const panelParts = [Panel, PanelToggle, PanelClose] as const;`) so consumers can import `panelParts` in one shot.
- **Missing-parent errors:** If someone drops `<button panelToggle>` outside a `<se-panel>`, Angular's default `NullInjectorError` is clear enough for veterans and cryptic for everyone else. A tiny helper or `inject(PanelStore, { optional: true })` with a human-readable error message saves debugging time. See `HighLightTDComponent` in [/crudStuff](/crudStuff) ([source](https://github.com/SanderElias/Samples/blob/main/src/app/crud-stuff/high-light-td/high-light-td.component.ts)).
- **Styling across projected boundaries:** Remember that projected content is styled by the _caller's_ component styles, not the host's encapsulated stylesheet. Expose CSS custom properties (`--panel-gap`, `--panel-padding`) on `:host` for layout and theming instead of reaching for `::ng-deep`.
- **`contentChildren()`:** This couples the parent and child tokens. Also, wrapping children the wrong way makes them "disappear". Those will give you a hard time and a "duh..." moment (as in "duh... I needed `{ descendants: true }`" or "crap... I needed `viewChildren` instead"). Using component-scoped DI solves this. There is one exception: when you can't deduce the DOM order from the data available and you really _need_ to know the order. For example, in a stepper with optional steps, the next/prev buttons need to navigate through the visible steps in order. (I know, the service holding the steps knows this, but hey, I was scrambling for an example!) You can compare both side by side in [/stepper](/stepper) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/stepper)).
- **Don't over-abstract too early:** A compound widget makes consumers write slightly more template markup than a one-liner `<app-badge label="New" />`. If a widget only has 4 inputs and no variants on the horizon, ship the leaf component and move on.

## Conclusion

Compound components aren't magic, and they aren't a rule you need to force onto every corner of your codebase. Keep feature components thin with feature services, keep simple leaf widgets simple, and reach for compound components when a genuinely reusable widget starts accumulating flags and layout variants.

Angular already hands you the three pieces you need: `ng-content` slots for structure, opt-in components and directives for behavior, and component-scoped DI with signals for coordination.

Stop letting complexity compound inside one Swiss-Army-knife widget. Break it into pieces that work together. And with that...

_You are ready to collect the **compound interest**._

# Dumb and dumber

No, this isn't a movie review of the 1994 Jim Carrey classic. (Although if you have never seen it, go fix that after reading this.)

This is about one of the most stubborn patterns in frontend architecture: **smart and dumb components** (also dressed up in fancier clothes as _container_ and _presentational_ components).

Let me put my cards on the table right away: **I think smart components were a dumb idea from the get-go.** And forcing the rest of your app to pretend to be "dumb" components to compensate? That's the _dumber_ part. I know this sounds harsh. Remember, I'm talking about patterns, not people. It was a workaround for limitations in the originating framework(/library?), not a universal truth.

## Where did this even come from?

The pattern got popularized back in 2015 by a famous React blog post ([Presentational and Container Components](https://medium.com/@dan_abramov/smart-and-dumb-components-7ca2f9a7c7d0)). At the time, in React, it solved a very specific problem: React had no built-in dependency injection, no scoped services, and Hooks didn't exist yet. If you didn't want every leaf component reaching straight into a global Redux store or doing ad-hoc fetches, your best workaround was to put all the data plumbing in a "container" component at the top and drill props down (and callbacks back up) to "presentational" children.

Here is the funny part: even the author of that post (Dan Abramov) added a big disclaimer at the top in 2019 (right after Hooks landed) saying he didn't recommend splitting components like that anymore.

Yet somehow, years later, Angular codebases are _still_ religiously enforcing smart/dumb like it was carved into stone tablets. We imported a workaround for a limitation Angular never even had!

## The "presentational component" myth

Take a look at your current app. Really look at the components in it. How many of them are genuinely generic, reusable UI widgets that know nothing about your domain?

Maybe a button, a date picker, a combobox, a modal wrapper. Ten percent of your app, tops. (And half of those are probably [native HTML elements](/blog/use-the-platform) in disguise anyway.)

The other 90%? They are **feature components**. An `OrderSummary`, a `BookmarkCard`, a `CheckoutShippingStep`, a `UserProfileHeader`. Most apps are built around _features_, and a feature has one or more models (with sub-models) tied directly to it.

Those components are never going to be dropped into a different feature, let alone published to npm. Pretending an `OrderSummary` is a "reusable presentational component" gives you all the ceremony of reusability for **zero actual reuse**.

## Four ways smart/dumb actively hurts you

If smart/dumb were just harmless extra typing, I'd shrug and move on. It isn't. It actively makes your codebase harder to read, slower to run, and more painful to change.

### 1. Input/output explosion and prop-drilling

When a "smart" parent owns all the data and all the actions, every layer below it turns into plumbing:

```html
<!-- The "smart" parent ends up wiring half the app in one template -->
<order-layout
  [order]="order()"
  [discounts]="discounts()"
  [shippingOptions]="shipping()"
  [canEdit]="canEdit()"
  (addItem)="onAddItem($event)"
  (removeItem)="onRemoveItem($event)"
  (applyCoupon)="onApplyCoupon($event)"
  (selectShipping)="onSelectShipping($event)"
/>
```

Now imagine `<order-layout>` doesn't even _use_ `discounts` or `applyCoupon`; it just forwards them down to `<order-totals>` and bubbles the event right back up. Add one new button three levels deep, and you are editing four files just to pass a new input down and a new output back up.

This is one of the fastest ways to blow straight past the 3-5 inputs/outputs guideline in [Code/Style guidelines](/blog/code-guidish) (and why I unpacked it in [the Why-Files](/blog/code-guidish-why)).

### 2. Upfront over-fetching (and performance cliffs)

I already touched on this in [Loading... please wait.](/blog/performance), because it shows up in almost every slow app I audit:

> [!NOTE] When one "smart" parent is responsible for feeding every "dumb" child below it, the path of least resistance is to fetch _all_ the data upfront at the top and pass giant hydrated objects down the tree.

It looks fast on your laptop with 20 mock records. Once real users show up with real datasets, you are shipping megabytes of JSON over the wire, parsing data for tabs the user never opened, and hydrating details for list rows that are scrolled off-screen.

Instead, let the parent fetch a paginated list of IDs (or lightweight summaries) and pass the `id` to each child. Each child pulls only the details it actually renders through a data service that handles caching and batching behind the scenes. The component shouldn't even have to care _how_ that data gets batched or cached.

### 3. Fake separation of concerns

The sales pitch for smart/dumb is "separation of concerns": keep logic out of your UI components!

Except smart/dumb doesn't actually keep logic out of your components. It just moves _all_ of it into one bloated "smart" component at the top of the feature! You didn't separate business logic from the UI; you built a God component surrounded by boilerplate wrappers.

Real separation of concerns puts business logic and feature models in **services** (plain TypeScript classes that have nothing to do with templates or DOM), leaving _every_ component thin and focused on rendering and user interaction.

### 4. The "easier to test" myth

I hear you thinking: _"Hold on! Dumb components are super easy to test: inputs in, DOM and outputs out!"_

Sure, testing a component with 10 inputs and 5 outputs looks clean in a conference slide. In a real app, though:

- All the interesting business logic moved into the giant "smart" parent, which is now a nightmare to test because it coordinates 8 child components and 6 services at once.
- Meanwhile, your "dumb" component tests are mostly checking that clicking a button emits an output that nobody in the test is actually handling.

When you put the feature's models and business logic into a service instead, you can unit-test the business logic directly with zero DOM setup, and testing any component that injects that service is as simple as providing a seeded (or fake) service in the test.

## What to do instead (keep it simple)

Angular gives us [hierarchical Dependency Injection](/blog/hierarchical-di) and [Signals](/blog/angular-signals-www) for a reason. Use them! Keeping things as simple as possible is always the goal (see [Dry kiss Yagni ASAP.](/blog/dry-kiss)).

### 1. Inject a feature or scoped service for feature components

Instead of passing feature models down and bubbling actions back up, put the models, derived state, and business logic into a feature service, or a small shared store provided for a handful of closely-knit components (see [Stating the state of state](/blog/state-of-state)):

```ts
// Not a global singleton (use `@Injectable()` without `providedIn` before Angular 22)
@Service({ autoProvided: false })
export class OrderStore {
  #order = signal<Order | undefined>(undefined);
  order = this.#order.asReadonly();
  itemIds = computed(() => this.#order()?.lines.map(line => line.id) ?? []);
  total = computed(() => calculateTotal(this.#order()));

  lineById(id: string) {
    return this.#order()?.lines.find(line => line.id === id);
  }

  applyCoupon(code: string) {
    // business logic lives here, not in a "smart" component
  }

  removeItem(id: string) {
    // state mutations stay inside the store
  }
}
```

Then provide it in the `providers` array of the feature's entry component or route so it is available to the feature and all its subcomponents:

```ts
@Component({
  selector: 'order-admin-panel',
  template: `<ng-content />`,
  providers: [OrderStore]
})
export class OrderAdminPanel {
  // ...
}
```

Notice that `autoProvided: false` is doing real work here. `OrderStore` is _not_ a global root singleton. Angular creates a fresh instance for each `OrderAdminPanel` (or feature route) and destroys it automatically when the user leaves. No stale state leaking across navigations, and you can even render two independent panels side by side without them stepping on each other.

Now any component inside that feature just injects `OrderStore` directly:

```ts
@Component({
  selector: 'order-coupon',
  template: `
    <input #code />
    <button type="button" (click)="store.applyCoupon(code.value)">Apply</button>
    <p>Total: {{ store.total() }}</p>
  `
})
export class OrderCoupon {
  store = inject(OrderStore);
}
```

Look at that component: **0 inputs, 0 outputs, 0 prop-drilling, and 0 business logic in the component.** The parent template doesn't even need to know coupons exist; it just renders `<order-coupon />`.

And in a `@for` list? Pass the one piece of context that makes each instance unique (usually an `id`, or a lightweight summary):

```html
@for (id of store.itemIds(); track id) {
  <order-line [itemId]="id" />
}
```

Then `<order-line>` takes that single `itemId` input and gets what it needs from `OrderStore`:

```ts
@Component({
  selector: 'order-line',
  template: `
    @if (line(); as item) {
      <span>{{ item.name }}</span>
      <button type="button" (click)="remove()">Remove</button>
    }
  `
})
export class OrderLine {
  itemId = input.required<string>();
  #store = inject(OrderStore);

  line = computed(() => this.#store.lineById(this.itemId()));

  remove() {
    this.#store.removeItem(this.itemId());
  }
}
```

Clean, flat, and no middle-layer components playing telephone. Even better: whether `OrderStore` pulls that line from an in-memory map, a cache, or a batched backend lookup is completely invisible to `<order-line>`.

#### Wait, doesn't injecting a store hide data flow?

I hear this objection a lot: _"With explicit inputs and outputs, I can look at the template and see everything flowing in and out!"_

That fear makes sense when your store is one massive global bucket that half the app mutates at will. With a feature-scoped store, it is the opposite:

- The dependency is explicit right at the top of the class (`inject(OrderStore)`).
- State is exposed as **readonly signals**, so a child component can't silently mutate state behind everyone's back.
- Every state change goes through an explicit method on the store (`applyCoupon`, `removeItem`).

You end up with _clearer_ data flow than chasing an output event up through four layers of templates just to find which parent finally wired up the handler.

### 2. Keep genuine UI primitives decoupled

Now, does this mean _every_ component should inject your app's stores? Of course not!

If you are building a **genuine, standalone reusable widget**, something like a date picker, a combobox, a QR code renderer, or a design-system dialog that has zero allegiance to any feature, keep it decoupled from feature and app stores. Give it clean, explicit inputs and outputs (3-5 by default, 6-7 if it's a configurable leaf widget).

And if that reusable widget keeps growing (more modes, custom headers, custom actions), switch to [**compound components**](/blog/compound-components): compose it with `ng-content` and directives, and give _that_ small group of closely-knit parts their own tiny component-scoped service so they can coordinate without prop-drilling either.

> [!TIP] Notice the pattern? Even reusable compound widgets benefit from a tiny component-scoped store. The only real antipattern is coupling a _generic_ widget to an _unrelated_ feature or global store.

## Conclusion

Stop sorting your components into "smart" and "dumb". Neither label helps you write simpler code.

Ask one much simpler question instead: **does this component belong to a feature, or is it a genuinely reusable UI primitive?**

- If it belongs to a feature (90% of your app): put the models and business logic in a feature or scoped service and inject it. Keep _all_ your components thin.
- If it is a genuinely reusable UI primitive: keep it decoupled with clean inputs/outputs (or compound components when it grows).

Just when I thought a component couldn't possibly be any dumber, you go and inject a feature service... and totally redeem yourself!

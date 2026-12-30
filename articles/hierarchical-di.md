# Injecting Sanity: Hierarchical DI from Scratch

Dependency injection is a design pattern where objects are given their dependencies rather than creating them themselves. It is a way to decouple the dependencies of objects from the objects themselves.
Cool, I wrote a textbook paragraph! Let's try again.
DI is a way to maintain your sanity. Yeah, better. But let's not dwell on what DI is. There are plenty of places where you can find that out. I don't like traveling the well-trodden path, so I'm going to skip the fundamentals.

## Let's start building

I learn by doing, so let's build a simple root injector. I'm using TS here, but this concept works in many languages.

```ts
type Constructor<T> = new () => T;
type InjectAbles = Map<Constructor<unknown>, InjectAble<unknown>>;

interface InjectAble<T> {
  identifier: Constructor<T>;
  instance?: T;
}

const rootInjectables: InjectAbles = new Map();

function inject<T>(constructor: Constructor<T>): T {
  const injectable = rootInjectables.get(constructor) ?? {
    identifier: constructor
  };
  if (injectable.instance !== undefined) {
    return injectable.instance as T;
  }
  injectable.instance = new constructor();
  rootInjectables.set(constructor, injectable);
  return injectable.instance as T;
}
```

There are _no_ smarts there. This is a fully working injector. It's not complete, and not something you should use in normal code, but it works. And it's a good base for the next step.
Let's unpack what we have here:

We have some typing: a way to describe a constructor. Let's not skim quickly over this one, as it is core to what an injector is. We expect to inject a `class`, and nothing else. Why? Well, because a class is the prime/only candidate for having a code-unit that combines state and logic. Functions should be pure, and if they are not, they are just an obfuscated class. (There is a little gray area there, but not much...) And if it doesn't need state, you don't need DI. I hear you say: "But isn't it also to swap out things in testing?" True, but that can be done with other patterns too. DI just makes that a bit easier. The true value is having control over how stateful singletons are created and managed.

Next is the `InjectAbles` type. That's a map that will hold the core of our system. We use the constructor as a key, and for every key we hold a potential `InjectAble<T>`. We hold the constructor, and the instance is optional. Wait... did I say optional? I did. There must be a reason for that. I want you to think about that, I'm not going to spoil the fun (just yet...).
And why, oh why do we hold the constructor to begin with? Can't we just use a string, or a symbol, or a... Well, yes, but no, we don't. Stay tuned, and find out ;)

Which brings us to `InjectAble<T>`. This is still very simple here, and in this example it could actually be replaced with just the instance. But we will grow this a little bit further down. I added the identifier in there for future reference. It's a map, so at a certain point in time this will help when we need to iterate over the values.

Next is the core of our system, the `inject` function. There is a secret trick in there. Did you spot it?
No? Well, I'm going to spoil this one prematurely. It is lazy instantiation. We only create an instance when we need it. But, I hear you say, you are doing it right there in all situations? Well, yes, but I don't want to _provide_ additional clues right now. Oh, crap, I just did, didn't I?

### How would we use this?

```ts
@Component({...})
class ProductRecommendations {
  productId = input.required<string>();
  productService = inject(ProductService);
  product = computed(() => this.productService.getProduct(this.productId()));
  user = inject(UserService).user; // get the current user as a signal
  pitchProducts = inject(ProductPitcher).pitch(this.user, this.product); // signal<ProductId[]>
}
```

Ok, Angular devs will feel right at home here, as that is eerily similar to what they use. But for the ones that are not into Angular (you're missing out, but ok... :-P), I'll unpack this a bit. The HTML where you use this component will look like this: `<product-recommendations [productId]="1" />`. That `productId` is a reactive input, not relevant for DI. Notice how I didn't put in a single type there? Yet, this code is fully type-safe. The `inject` function holds the secret sauce. TS figures out the type of `ProductService` based on the argument you pass to `inject`, and the rest is inferred from there. Pretty cool, right?
So on the line where I assign the user, I don't need to keep a reference to the service itself. The user is a property on that service. As that's the only thing I need, I can just access it directly here. The same goes for the pitch products.
Nice, right?
That also explains why we hold the constructor instead of a string or symbol: we can call `new` on it, and TypeScript can infer the type of the injected service. It's all about the types!

An observant reader would go like: "Euh, why don't you use the `inject()` function inside of `ProductPitcher` and replace most of that thing with `pitchProducts = inject(ProductPitcher).pitch(this.productId)`?" Well, that would be a poor sample, but yes, that's a better option.

## Ok, we're cooking now!

Done, ship it! Preferably on a Friday afternoon. Right?

Perhaps, I don't see any reason not to ship on a Friday afternoon...

But the real problem is we only have a single-level injector. While that is useful, there is so much more we can do. Let me sketch you a stateful product service:

```ts
class ProductService {
  product: Product | undefined = undefined;
  loading = true;
  error: Error | undefined = undefined;

  async getProduct(id: ProductId) {
    this.loading = true;
    this.error = undefined;
    this.product = undefined;
    try {
      const product = await fetchProduct(id);
      this.product = product;
    } catch (error) {
      this.error = error as Error;
    } finally {
      this.loading = false;
    }
  }
}
```

We can inject this service, and we will have a shared instance. When we load a new product, all components that use this service will see the new product. That's really useful, right?

Well, that's one use. But remember our `PitchedProducts`? It returns an array, so there is an implied expectation that we have a `<pitched-product [id]="productId" />` in our template somewhere. That one is still pretty easy to work around. However, I'm fairly sure that component will have a `<product-image-gallery [id]="productId" />` inside it. Right?

Think. That. One. Through. ;)

Of course there are many solutions, and multiple patterns that cater for a relatively simple use case like that.
If your mind goes to: "Oh, I will just put the complete product in the inputs," well, [Dumb and Dumber](/blog/dumb-and-dumber) is probably something you should read.

Btw, passing the product in as an input isn't the worst pattern, but it creates a coupling that is not always desirable. Plus, it can lead to a lot of boilerplate code. But back to the program — I was talking about DI. Let's try to stay on track a bit.

A good solution for problems like this is having a hierarchical injector system.

## Hierarchical DI

Rethink the `PitchedProduct` component. If that component gets its own `ProductService` instance, it triggers a fetch. And if `ProductImageGallery` gets its own `ProductService` instance, it triggers a fetch as well... You see the problem? Two fetches. Not efficient.

But when we can give each `PitchedProduct` instance its own `ProductService` instance, and a way to pass it down to its children like `ProductImageGallery`, we can avoid the second fetch. That is in essence what a hierarchical injector system allows us to do. It lets you express: "hey, this feature of your app-tree is sharing this specific instance of the service."

```mermaid
flowchart TD
  Root["Root (UserService)"] --> List["PitchedProducts"]
  List --> P1
  List --> P2

  subgraph S1 ["PitchedProduct #1"]
    P1["provides: ProductService A"] --> G1["ProductImageGallery"]
    G1 -. "inject(ProductService)" .-> P1
  end

  subgraph S2 ["PitchedProduct #2"]
    P2["provides: ProductService B"] --> G2["ProductImageGallery"]
    G2 -. "inject(ProductService)" .-> P2
  end
```

In the diagram above, you can see how each `PitchedProduct` provides its own `ProductService` instance, and `ProductImageGallery` consumes that service.

### How layers map to the tree

Separating presentation from logic is already a big win with plain DI, but a hierarchical injector takes it a step further: your architectural layers map directly to levels in the app tree.

I often end up with three layers of services, each living where its lifetime makes sense:

- **IO layer (root):** talks to the outside world — backend APIs, IndexedDB, WebSockets — and parses raw responses into something usable. One instance for the whole app.
- **Data layer (root):** handles caching and keeps local data fresh. Again, you want a single source of truth shared across the app.
- **Business / feature layer (branch):** combines data from the layers below into what a specific feature or component subtree actually needs. Providing this on a branch — like `PitchedProduct` — means every child shares the same state, siblings don't step on each other, and when that branch disappears, its state goes with it.

Meanwhile, your components stay thin and focused on presentation. They just call `inject()` and don't have to care *which* level in the tree provided the instance. Your `Product` service just has to focus on a single product and all the things that are needed for that one product. The decision to have multiple is not a concern you have to deal with. When you end up in a part of the app-tree that needs its own, just provide it there, and all of its children will use the same one — again, without having to think about it, nor about the context it's living in.

## Enough blablabla

Let's get on with building one. After all, through building we gain understanding.

First we need a way to provide an injectee in a node on the tree.

```ts
interface Provider {
  injectAbles: InjectAbles;
  parent?: Provider;
}

const root: Provider = { injectAbles: rootInjectables };

function provide(classes: Constructor<unknown>[], parent = root): Provider {
  const injectAbles: InjectAbles = new Map();
  classes.forEach(dep => injectAbles.set(dep, { identifier: dep }));
  return { injectAbles, parent };
}
```

Remember what I said about the instance being optional? This is where that comes together.
Here we have a `provide` function. It takes a list of constructors and a parent.
We can use it like this:

```ts
class PitchedProduct {
  scope = provide([ProductService]);
  gallery = new ProductImageGallery(this.scope);
}

class ProductImageGallery {
  constructor(public scope: Provider) {
    this.product = inject(ProductService, this.scope); // passing scope explicitly for now
  }
}

const pitchedProducts = [new PitchedProduct(), new PitchedProduct()];
```

Yeah, that seems like a load of hassle, but we are taking baby steps here. Manually handling the scope is not something you want. But it is part of understanding how a hierarchical injector works.
The next step is: how can we automate this a bit more?

```ts
let currentScope: Provider = root;

function runIn<R>(scope: Provider, fn: () => R): R {
  const previous = currentScope;
  currentScope = scope;
  try {
    return fn();
  } finally {
    currentScope = previous;
  }
}

class PitchedProduct {
  scope = provide([ProductService]);
  gallery = runIn(this.scope, () => new ProductImageGallery());
}

class ProductImageGallery {
  product = inject(ProductService); // uses currentScope — no scope arg needed
}
```

Well, that's better! But it's still not ideal. It's verbose and error-prone. Can we do better? Do we have something to decorate the `PitchedProduct` constructor with?

```ts
@Provide(ProductService)
class PitchedProduct {
  product = inject(ProductService);
  gallery = create(ProductImageGallery);
}

class ProductImageGallery {
  product = inject(ProductService);
}
```

That looks good, but euhm, aren't we skipping a few details right here? This is the whole "how to draw an owl" meme!
Well, putting in the code for the `Provide` decorator at this point would be confusing. What it does is attach the list of provided things to the `PitchedProduct` class.
Then we use a small `create` function:

```ts
function create<T>(ctor: Constructor<T>): T {
  const provides = (ctor as any).provides;
  const scope = provides ? provide(provides, currentScope) : currentScope;
  return runIn(scope, () => new ctor());
}
```

This `create` checks if the provided constructor has a `provides` property. If it does, it creates a new scope using the `provide` function; otherwise it uses `currentScope`. Then it uses our `runIn` helper to run the constructor in that scope. Notice that once `runIn` finishes, `currentScope` pops right back — which is also why Angular's `inject()` only works inside an injection context (like a constructor or field initializer) unless you use `runInInjectionContext`.

The piece you are still missing is in the updated `inject` function.

```ts
function findProvider(
  constructor: Constructor<unknown>,
  scope: Provider = currentScope
): Provider {
  if (scope.injectAbles.has(constructor)) {
    return scope;
  }
  return scope.parent ? findProvider(constructor, scope.parent) : root;
}

function inject<T>(constructor: Constructor<T>): T {
  const owner = findProvider(constructor);
  const injectable = owner.injectAbles.get(constructor) ?? {
    identifier: constructor
  };
  if (injectable.instance === undefined) {
    injectable.instance = runIn(owner, () => create(constructor));
    owner.injectAbles.set(constructor, injectable);
  }
  return injectable.instance as T;
}
```

Our `inject` now walks up the tree through `findProvider` until it finds a scope that provides the requested constructor (falling back to `root`). Then it either returns the cached instance or lazily creates one in that owning scope.
Underneath all its optimizations, that is the exact mental model Angular's hierarchical DI uses when it instantiates components for you.

### `InjectAble`

Remember I told you we would extend on that? I lied, at least for this article. But for real-world apps we need a bit more. At least a `destroy` comes to mind. When we are destroying a scope, we also want to destroy all the injectees that are in that scope, in the right order. And perhaps we want some more lifecycle things — not an init, because we are using classes and can use the constructor for that. But things like multi-providers, factories, overrides, circular dependency handling, etc., etc., etc. We might even want to adapt scope resolution, like Angular's `skipSelf` and `self`.

## Want more?

I created a fully working version in ~120 lines of plain TypeScript (including `@Provide`, `create()`, lazy instantiation, and sibling scopes). Check out [simple-injector.service.ts](https://github.com/SanderElias/Samples/blob/main/projects/simple-injector/src/lib/simple-injector.service.ts) and its [tests](https://github.com/SanderElias/Samples/blob/main/projects/simple-injector/src/lib/simple-injector.service.spec.ts). It takes care of a few things I left out of the article for simplicity, including the code for the `Provide` decorator. You can grab that and play with it if you like.

## Conclusion

Hierarchical DI looks intimidating from the outside, yet the core idea fits on a napkin: give each branch of your app tree its own scope, walk up to the nearest provider, and let components stay blissfully unaware of where their services come from. Everything else — factories, lifecycle hooks, overrides — is just refinement on top of that same tree.

_With this, I hope I injected some sanity into DI for you!_

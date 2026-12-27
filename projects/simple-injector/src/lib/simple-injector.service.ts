class Root implements Provider {
  identifier = Root;
  injectAbles: InjectAbles = new Map();
  providers = new Set<Provider>();
  parent: Provider = this;
}

type Constructor<T> = new () => T;
type InjectAbles = Map<Constructor<unknown>, InjectAble<unknown>>;

interface InjectAble<T> {
  identifier: Constructor<T>;
  instance?: T;
  provider: Provider;
}

interface Provider {
  identifier: Constructor<unknown>;
  injectAbles: InjectAbles;
  providers: Set<Provider>;
  parent: Provider;
  // onDestroy?: () => void; // not yet implemented
  // onInit?: () => void; // not yet implemented
}

const root: Provider = new Root(); // circular reference, make the root the parent of itself

// The scope code is currently running in. Only changed through `runIn`.
let currentScope: Provider = root;

// Instances remember their scope under `providerSymbol`; classes declare theirs under `providesSymbol`.
export const providerSymbol = Symbol('provider');
const providesSymbol = Symbol('provides');

/** Run `fn` with `scope` as the current scope, then restore the previous one. */
function runIn<R>(scope: Provider, fn: () => R): R {
  const previous = currentScope;
  currentScope = scope;
  try {
    return fn();
  } finally {
    currentScope = previous;
  }
}

/** Create a child scope under `parent` that lazily provides `classes`. */
export function provide(
  classes: Constructor<unknown>[] | Constructor<unknown>,
  identifier: Constructor<unknown>,
  parent: Provider = currentScope
): Provider {
  const list = Array.isArray(classes) ? classes : [classes];
  if (list.length === 0) {
    throw new Error('No providers provided');
  }
  const scope: Provider = {
    identifier,
    injectAbles: new Map(),
    providers: new Set(),
    parent
  };
  list.forEach(dep =>
    scope.injectAbles.set(dep, { identifier: dep, provider: scope })
  );
  parent.providers.add(scope);
  return scope;
}

/**
 * Class decorator: declares the classes this class provides when instantiated
 * via `create()` or `simpleInject()`. Metadata only — does not wrap the class.
 */
export function Provide(...classes: Constructor<unknown>[]) {
  if (classes.length === 0) {
    throw new Error('No providers provided');
  }
  return (target: Constructor<unknown>) => {
    (target as any)[providesSymbol] = classes;
  };
}

/**
 * Create a fresh instance of `target`.
 * If `target` has `@Provide(...)`, a new child scope is created for it under
 * `host`'s scope (or `currentScope`). The resulting scope is stored on the
 * instance under `providerSymbol`, so methods can call `simpleInject(Dep, this)`.
 */
export function create<T>(target: Constructor<T>, host?: object): T {
  const parentScope: Provider = (host as any)?.[providerSymbol] ?? currentScope;
  const classes: Constructor<unknown>[] | undefined = (target as any)[
    providesSymbol
  ];
  const scope = classes ? provide(classes, target, parentScope) : parentScope;
  const instance = runIn(scope, () => new target());
  if (instance && typeof instance === 'object') {
    (instance as any)[providerSymbol] = scope;
  }
  return instance;
}

/**
 * Get a cached instance of `target`: the nearest provider (walking up) wins.
 * Pass `this` as `host` to start at the scope of a `create()`-d instance,
 * otherwise the current scope is used (e.g. while a constructor runs).
 * Not provided anywhere? It is registered at the root, like `providedIn: 'root'`.
 */
export function simpleInject<T>(target: Constructor<T>, host?: object): T {
  const scope: Provider = (host as any)?.[providerSymbol] ?? currentScope;
  const owner = getProvider(target, scope) ?? root;
  const injectable = owner.injectAbles.get(target) ?? {
    identifier: target,
    provider: owner
  };
  if (injectable.instance === undefined) {
    injectable.instance = runIn(owner, () => create(target));
    owner.injectAbles.set(target, injectable);
  }
  return injectable.instance as T;
}

export function getProvider<T>(
  target: Constructor<T>,
  provider: Provider = currentScope
): Provider | undefined {
  if (provider.injectAbles.has(target)) {
    return provider;
  }
  if (provider.parent === provider) {
    // at the top of the tree, just bail
    return undefined;
  }
  return getProvider(target, provider.parent);
}

export const dumpTree = (provider: Provider = root, indent = 0) => {
  console.log(' '.repeat(indent), provider.identifier.name);
  provider.injectAbles.forEach(injectable => {
    console.log(' '.repeat(indent + 2), injectable.identifier.name);
  });
  provider.providers.forEach(child => dumpTree(child, indent + 2));
};

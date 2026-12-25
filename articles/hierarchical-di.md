# Inject funny title here...

Dependency injection is a design pattern where objects are given their dependencies rather than creating them themselves. It is a way to decouple the dependencies of objects from the objects themselves. 
Cool, I wrote a textbook paragraph! Let's try again. 
DI is a way to maintain your sanity. Yeah, better. But let's not dwell on what DI is. There are places enough where you can find that out. I don't like traveling the threaded path, so I'm going to skip the fundamentals.

# Let's start with building.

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

There is _no_ smarts there. This is a fully working injector. It's not complete, and not something you should use in normal code, but it works. And it's a good base for the next step.
Let's unpack what we have here:

We have some typing. A way to describe a constructor. Let's not skim quickly over this one, as it is core to what an injector is. We expect to inject a `class`, and nothing else. Why? Well, because a class is the prime/only candidate for having a code-unit that combines state and logic. Functions should be pure, and if they are not, they are just an obfuscated class. (there is a little gray there, but not much..). And if it doesn't need state, you don't need DI. I hear you say; But its also to swap out things in testing? True, but we can ben done with other patterns too. It makes it just a bit easier. The true value is having control over the how statefull signletons are created and managed.

Next is the `InjectAbles` type. That's a map that will hold the core of our system. We use the constructor as a key, and for every key we hold a potential InjectAble<T>. We hold the constructor, and the instance is optional. Wait... did I say optional? I did. There must be a reason for that. I want you to think about that, I'm not going to spoil the fun (just yet....).
And why, oh why do we hold the constructor to begin with? Can't we just use a string, or a symbol, or a ... Well, yes, but no, we don't. Stay tuned, and find out ;) 

Which brings us to `InjectAble<T>`. This is still very simple here, and in this example it could actually be replaced with just the instance. But we will grow this a little bit further down.

Next is the core of our system, the `inject` function. There is a secret trick in there. Did you spot it?
No? Well, I'm going to spoil this one prematurely. It is lazy instantiation. We only create an instance when we need it. But, I hear you say, you are doing right there in all situations? Well, yes, but I don't want to _provide_ additional clues right now. Oh, crap, I just did, didn't I? 








[code-unit](./FIndCorectLinkTOCOdeUnitExplainer)
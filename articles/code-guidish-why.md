# Code/Style guidelines: the why

This is the companion article to [Code/Style guidelines](/blog/code-guidish).

The main guide is intentionally short and to the point. It works best as a quick checklist for humans and a compact set of instructions for LLMs. Keeping it terse, however, leaves very little room to explain *why* each rule exists. Without the *why*, guidelines tend to fail in one of two ways:

- People ignore them because they look like arbitrary personal preferences.
- People (and especially LLMs) follow them so mechanically that they make the codebase worse just to satisfy a number.

Below is the reasoning, the trade-offs, and the common traps behind each guideline.

## First: why "smell triggers" instead of hard rules?

When I originally wrote [Code/Style guidelines](/blog/code-guidish), I wrote it for humans. Humans are reasonably good at reading "keep functions around 15-25 lines" as *"if this gets long, pause and check if it's doing too much."*

LLMs don't naturally read it that way. Give an LLM a number without context, and it will happily slice a clean, linear 40-line workflow into five single-use 8-line helper functions, or hide component inputs inside a global service just to get an API count down to 4.

The numbers in the guide are **smoke alarms, not speed limits**:

- When an alarm goes off, stop and check whether your code-unit has accumulated too many responsibilities or hidden complexity.
- If the code is genuinely cohesive and clear as-is, keep it. If you're intentionally bending a guideline, leave a short comment explaining why.
- The one intentional hard rule with no wiggle room is the ban on `ALL_CAPS` identifiers (Rule 6). More on that below.

## 1. Document the *why*, not the *what*

Code is already a precise description of *what* happens. If a reader can't tell *what* a block of code does, the fix is almost always better naming or simpler structure, not a comment narrating the syntax.

What code **cannot** tell a future reader is *why*:

- Why is this seemingly redundant guard clause here?
- What invariant does the caller have to uphold?
- What subtle side effect does this call trigger?
- Why are we doing something ugly to work around a quirk in a browser or library?

Linking the **issue or 3rd-party bug report** turns mystery code into a verifiable decision. Six months later, someone can click the link, see whether the upstream bug was fixed, and either safely delete the workaround or keep it with confidence.

The same logic applies to **TSDoc**: in TypeScript, the compiler already communicates parameter and return types. Boilerplate like `@param id The user id` adds visual clutter that quietly rots out of sync with the signature. TSDoc earns its space when it documents contracts, invariants, edge cases, and intent that types cannot express.

And if you intentionally break a rule from the guide, a one-line comment explaining *why* tells the next reader (human or LLM) that it was a deliberate trade-off rather than an oversight, so they won't "fix" it back into a bug.

## 2. Follow the modern Angular Style Guide (with two divergences)

Even outside Angular projects, picking a solid, modern style guide eliminates hundreds of tiny, low-value decisions. Consistent code lowers the mental friction of jumping into an unfamiliar file.

I intentionally diverge from the modern [Angular Style Guide](https://angular.dev/style-guide) in two places:

1. **Keep suffixes on file names, drop them on class names.**
   File suffixes (`user-card.component.ts`, `auth.service.ts`, `bookmark.model.ts`) aren't redundant noise; they are a **classification**. They make folder trees scannable at a glance, make fuzzy file search in your editor fast (`bookmark.model` vs `bookmark.component`), and let linters, bundlers, and test runners target categories cleanly with globs.
   Class names, on the other hand, live *inside* code, imports, and DI. Dropping `Component` or `Service` from the class name (`UserCard`, `Auth`, `LibraryStore`, `SyncEngine`) encourages **functional, domain-driven naming** rather than repeating framework plumbing on every symbol.
2. **No `ALL_CAPS` identifiers.**
   Rule 6 wins wherever the style guide disagrees.

## 3. Small, focused functions (15-25 lines) and named functions

Nothing magically breaks on line 26. The 15-25 line range is simply where functions tend to quietly pick up a second or third responsibility, mixing orchestration with low-level details or accumulating edge-case branches that become hard to test in isolation.

That said, splitting *blindly* creates "ravioli code": a clean 35-line linear sequence (a handshake, a migration, a state transition) turned into five single-use helpers that force the reader to jump up and down the file just to follow a straight line. Split along real responsibilities or reusable sub-steps, never just to shrink a line count.

Tests and specs are exempt because good tests are intentionally explicit, self-contained, and readable top-to-bottom. Over-abstracting tests hides what is actually being verified when a test fails.

As for **preferring named functions** (and keeping anonymous arrow functions to one-liners):

- Naming a function forces you to summarize *what* it does. `.filter(isActiveBookmark)` reads like prose; an inline 10-line arrow inside `.filter(...)` forces the reader to parse the implementation just to understand the filter condition.
- Named functions (including `const parseHeader = (...) => { ... }`) show up clearly in stack traces and profiler flamegraphs instead of a wall of `(anonymous)`.

## 4. Small files (~150 lines)

Human working memory is small. When a file fits on your screen (or close to it), you can hold the whole unit in your head without scrolling up and down to remember what was declared at the top.

Just like function length, ~150 lines is a signal to look for natural boundaries, not a quota that justifies dumping leftover functions into an artificial `something-helpers.ts` junk drawer. A cohesive 180-line module is better than two half-coupled 90-line files that constantly import each other.

Tests and specs are exempt here too. **Schemas** are a separate case: procedural code-size rules don't apply to a schema definition, *but* if a single schema needs more than ~125 lines to describe, that's still a strong smell. It's just a [data/model design](/blog/what-is-data) smell (an entity trying to represent too many concepts at once) rather than a code-structure one.

## 5. Limit indentation levels (max 4)

Every level of nesting pushes another condition onto your mental stack: *"I'm inside this loop, when `user` exists, unless `isArchived` is true, and only when the retry succeeded..."* By level 5, most readers have lost track of the outer branches, and bugs love to hide in the `else` paths nobody can trace anymore.

Early returns and guard clauses clear edge cases out of the way at the top of a function and keep the happy path flat along the left margin.

One subtle trap: **nested functions or classes inside other functions, methods, or classes still count toward indentation depth.** Nesting a helper inside a method doesn't reset cognitive load; it hides extra scopes inside scopes and lets inner code implicitly close over outer variables. Extracting helpers to module scope makes their inputs explicit, keeps nesting shallow, and makes them trivial to read and test.

## 6. Meaningful names (and why NO `ALL_CAPS`)

Good names are the highest-leverage documentation in any codebase. A well-named code-unit tells you its role before you read a single line of its body.

And yes, the ban on `ALL_CAPS` is serious. Here is the *why* behind the rant:

- `SCREAMING_SNAKE_CASE` comes from 1970s C `#define` preprocessor macros. Macros had no scope, no type checking, and performed raw text substitution that could silently break surrounding code, so shouting their names was a genuine hazard warning.
- In modern TypeScript and JavaScript, `const` already tells both the compiler and the reader that a binding won't be reassigned, and every editor shows the literal value and type on hover.
- Writing `MAX_RETRY_COUNT` doesn't add safety or clarity. It just hijacks visual attention away from the logic that actually matters, making mundane configuration values louder than the control flow around them.

When an external system hands down an `ALL_CAPS` name (an environment variable like `CI`, an HTTP verb, a Web Crypto string like `'AES-GCM'`, or a framework token), you have to accept it at that boundary. You don't have to like it, and you never need to invent new ones in your own code.

## 7. Prefer composition over inheritance

Inheritance forces you to design a rigid taxonomy upfront, usually at the exact moment you understand the domain the least. As requirements evolve, shared base classes accumulate flags, protected hooks, and subtle coupling where changing a parent class unexpectedly breaks a distant subclass.

Composition flips the model: build small, focused units (components, `ng-content` slots, composable directives, `hostDirectives`, pure functions) and assemble them where needed. Each piece stays simple, reusable in combinations you didn't anticipate, and easy to test without setting up an inheritance hierarchy.

## 8. Keep inputs, outputs, and parameters low (3-5 combined)

This rule is often the one that takes the longest to appreciate, especially for UI components, because 3-5 *combined* feels tight at first glance. That tightness is intentional.

Every input, output, or parameter expands the public surface of a code-unit. Worse, parameters rarely stay passive: each extra input usually adds branches or conditionals *inside* the unit. Five boolean or mode inputs don't create 5 cases; they can create up to `2^5 = 32` state combinations to reason about, style, and test. When a unit crosses 5, it is almost always doing more than one job.

### Grouping parameters into objects: value objects vs. grab-bags

TypeScript doesn't have built-in named parameters, so passing an object is often the cleanest API, **when the object represents something real**:

- **Good:** A cohesive **domain/value object** (for example, `createBookmark(draft: BookmarkDraft)` instead of six positional strings). It names a real concept, prevents argument-order bugs, and scales cleanly.
- **Good:** An **optional options bag** where every field inside is related, optional, and the options object itself is optional.
- **Bad:** Sweeping six unrelated required parameters into a generic `config` or `params` object just to claim "look, it only takes 1 parameter!" That hides complexity behind curly braces without reducing it at all.

### The UI component fork: leaf widgets vs. compound components

On UI components, creeping past 5 inputs/outputs usually points to one of three missed improvements:

1. **Missing composition:** Passing `[showEdit]`, `[showDelete]`, `[deleteLabel]`, `(edit)`, `(delete)`, `(share)` into a card instead of projecting an actions slot with `ng-content`.
2. **Unbundled domain data:** Passing `[url]`, `[title]`, `[description]`, `[tags]` individually instead of `[bookmark]`.
3. **Unpaired two-way state:** Separate `[open]` and `(openChange)` where a single `model()` represents one concept.

At the same time, treating 3-5 as a **rigid ceiling** on UI components backfires in two ugly ways:

- Injecting a stateful store/service directly into a presentational component just to make inputs disappear (trading explicit data flow for hidden coupling).
- Collapsing clean, self-documenting outputs like `(edit)`, `(delete)`, `(open)` into a vague `(action)` output plus a `switch` statement at the call site just to lower the count.

That gives us a clear, practical decision boundary for UI components:

- **3-5 combined:** The healthy default target.
- **6-7 on a genuine, stable leaf widget** (like a reusable tag picker, combobox, or date input): Totally fine if the API is cohesive and stable, and much better than gaming the count with hidden services or vague events.
- **High probability that even 6-7 won't cut it** (more modes, custom headers/actions, layout variants on the horizon): That's the inflection point to switch to **compound components** (`ng-content` and composable directives) instead of endlessly bolting on inputs #8, #9, and #10.

## 9. Keep injected dependencies (DI) low (3-5)

Injected dependencies are just another kind of input, except they're easier to overlook because they live inside the class body rather than the template or call signature.

When a component or service injects 8 or 10 dependencies, two things are usually happening:

- The unit is orchestrating too many concerns at once.
- Testing it turns into a wall of mock setup before you can assert a single behavior.

The fix mirrors Rule 8: either split the code-unit along its responsibilities, or introduce a **cohesive domain facade** that owns one real workflow. Avoid "grab-bag" aggregating services that just re-export seven unrelated services under one roof; that's the DI equivalent of a `params` object.

## 10. Be frugal with 3rd-party dependencies

Every dependency you install is not free code; it is an ongoing maintenance contract. It adds bundle weight, transitive dependencies, upgrade churn, security advisories, and someone else's abstractions leaking into your architecture.

Before reaching for a package:

- Check what [the platform](/blog/use-the-platform) already gives you natively (`<dialog>`, `Intl`, `Web Crypto`, `IndexedDB`, `DOMParser`, `URLPattern`, `structuredClone`, and more).
- If a small, focused 20-line function covers your actual need, owning those 20 lines is almost always cheaper than adopting a general-purpose library built for 50 edge cases you don't have.
- When a 3rd-party library *is* genuinely worth it (for a complex domain you shouldn't hand-roll), isolate it to the feature that needs it, lazy-load it when possible, and document **why** it's there so future maintainers know whether it's still pulling its weight.

## 11. Stick to plain CSS

CSS frameworks, preprocessors like SCSS, and heavy PostCSS pipelines exist largely because of gaps in CSS from a decade ago. They are 3rd-party dependencies too, with their own syntax, build steps, upgrade pain, and mental models.

Modern plain CSS already ships custom properties, native nesting, `@layer` (see [CSS specificity](/blog/css-specificity)), container queries, `:has()`, and modern color spaces right in the browser. Paired with Angular's built-in component style isolation (see [Component Styling](/blog/component-styling)), plain CSS keeps your build simpler, makes DevTools show the exact styles you wrote, and ages far better than any framework-specific styling dialect.

## 12. Automate formatting and linting

Humans are inconsistent at formatting and shouldn't spend code-review energy debating quotes, trailing commas, or import order. Let a formatter (Prettier, Biome) and a linter (ESLint, Oxlint) handle every mechanical rule automatically, both locally and in CI.

Even better: once your team agrees on a convention, encode it as a lint rule when you can. Automated feedback at save-time beats repeating the same review comment ten times, and frees code reviews to focus on architecture, edge cases, and intent. Just remember to revisit your rules periodically so they evolve alongside the language and platform instead of ossifying into legacy dogma.

## Wrapping up

Every single rule in [Code/Style guidelines](/blog/code-guidish) aims at the same two goals: **keeping cognitive load low** and **making future change safe and cheap**, for both humans and LLMs.

Keep the main guide nearby as the fast reference, and remember the balance from [DRY, KISS, YAGNI, ASAP](/blog/dry-kiss): optimize for clarity and cohesion, never for blindly pleasing a metric. And when you have a good reason to break a guideline, write down the *why* so the next person doesn't have to guess.

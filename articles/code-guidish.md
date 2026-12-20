# Code/Style guidelines

In this document I will jot down my guiding principles for writing and architecting code.
Some of the things might be controversial, but I believe they will help to keep the codebase maintainable, readable and easy to understand.

This guide is a forever in progress document that I update from time to time.

> [!IMPORTANT] A note for both humans and LLMs: most items below are **code-smell triggers and heuristics**, not rigid numerical targets to game. Don't shatter cohesive code or invent awkward abstractions just to satisfy a line count or parameter cap. The one hard rule with zero wiggle room is Rule 6's ban on `ALL_CAPS` identifiers.

1. Document your code. Add comments where necessary to explain the why, not the what.
   - Use TSDoc style comments for public APIs, focusing on contracts, invariants, side effects, and intent that aren't already obvious from the TypeScript types.
     - Skip boilerplate `@param`/`@returns` descriptions that just restate the type signature.
   - Add readme files to explain the purpose of the [^code-unit].
     - Most files don't need a separate readme, but for larger code-units it helps.
   - Keep comments up to date with code changes.
   - Working on an issue? Put a link to the issue in the comment.
   - Working around a 3rd-party bug? Put a link to the bug report in the comment.
   - I'll add a separate article about documenting code later.

2. Follow the modern [Angular Style Guide](https://angular.dev/style-guide) as much as possible.
   - Read it, it even applies to non-Angular code.
   - When in doubt, follow it — with two intentional divergences:
     - **File suffixes vs. class names:** Keep the suffixes on **file names** (e.g. `user-card.component.ts`, `auth.service.ts`) — those extensions are just a useful classification. Drop them from **class names** (`UserCard`, `Auth`) where cleaner, more functional naming is a big win.
     - **No `ALL_CAPS`:** Rule 6 overrides the Angular Style Guide wherever they disagree.

3. Keep functions and methods small and focused.
   - Aim for single responsibility principle.
   - If a function/method in production code exceeds 15-25 lines, treat it as a **code-smell trigger** to check whether it has multiple responsibilities — not a strict line-count target.
   - Don't fragment cohesive linear logic into single-use micro-helpers just to get under a number.
   - This applies to production code, not test/spec files.

4. Keep the size of your files small.
   - When possible, make sure it fits your screen without scrolling.
   - When a production file exceeds ~150 lines, treat it as a **code-smell trigger** to consider splitting it along clear responsibilities — not a hard ceiling that forces artificial `*-helpers` junk drawers.
   - Applies to production code, not test/spec files.
   - Doesn't strictly apply to schemas either — though if a schema needs more than ~125 lines, that's still a huge smell, just a data/DB smell rather than a code one.

5. Limit the number of indentation levels.
   - Aim for a maximum of 4 levels of indentation; prefer early returns and guard clauses over deep nesting.
   - If you find yourself exceeding this, consider refactoring.
   - Deeply nested code is hard to read and understand.
   - Nested functions or classes declared inside other functions, methods, or classes **still count** toward your nesting depth — don't reset the counter by nesting definitions; extract them instead.

6. Use meaningful and descriptive names.
   - Choose names that clearly convey the purpose of your code-unit.
   - Be consistent, use a naming convention that fits your project.
   - Don't SHOUT your variable names. (NO ALL CAPS!!!!)
     - Not even for constants. The `const` keyword already tells you it is a constant.
     - Not ever.
     - There is **no exception** to this rule.
     - Never.
     - Ever.
     - Some "conventions" (including the Angular Style Guide) say otherwise? Ignore them — they are wrong there.
     - When an external API, env var, or framework hands down an `ALL_CAPS` name, that is what it is at the boundary (you still don't have to like it) — just never mint new ones of your own.
     - Just don't do it.
     - When in doubt, don't do it.
     - If you think you have a proper reason, come talk to me about it. I'll give you some free counselling. I will probably have to refer you to a real therapist though.
     - None of the above is a joke! Just don't do it.
     - (No, I don't have pet peeves. Why do you ask?)

7. Prefer composition over inheritance.
   - Favor using smaller, reusable components and composable directives over large, monolithic ones.
   - This promotes code reuse and easier testing.

8. Keep the number of inputs/outputs/parameters low.
   - This is an early warning sign that your code-unit has too many responsibilities.
   - This reduces cognitive load.
     - Those things define the API of your code-unit.
     - The more there are, the harder it is to understand and use it.
     - There is a high probability that each of them will cause conditionals inside of your code-unit.
     - This increases complexity and reduces readability.
   - Aim for a maximum of 3-5 inputs/outputs/parameters (combined!) per code-unit.
   - Grouping parameters into objects:
     - Passing a cohesive **domain/value object** (representing a real domain concept) is completely fine.
     - Optional options bags are valid when the grouped fields are related, optional, and the group itself is optional.
     - Don't cheat the limit by shoving unrelated parameters into a grab-bag `config`/`params` object.
   - For UI components:
     - 3-5 combined is the default target.
     - 6-7 on a **genuine, stable leaf widget** is fine — prefer explicit inputs/outputs over hiding state in an injected service or collapsing distinct outputs into a vague `(action)` event just to game the count.
     - When there is a high probability that 6-7 still won't cut it (extra modes, custom actions, layout variants), move to **compound components** (`ng-content` / composable directives) instead of bolting on more inputs and outputs.

> [!NOTE] code-unit: this means a variable, a function, a Class, a Macro, a Decorator, a Template, a Partial, a Component, a Module, a Package, a Library, a Framework, a Service, a Microservice, a Plugin, a Middleware, a Hook, a Mixin, a Trait, an Aspect, a ... you get the idea. There are many ways to abstract code away. Choose the one that fits your language and your problem best.

## Conclusion

Following these guidelines will help you write clean, maintainable, and readable code. Remember that (aside from the no-`ALL_CAPS` rule) these are guidelines and smell triggers, not strict rules. Use your judgment, optimize for clarity and cohesion rather than mechanical compliance, and adapt them to fit the specific needs of your project.
I will add more guidelines over time, so check back every now and then. Also I will add some explanations and examples (or links to relevant articles) later.

<span style="display:none;">
## (old version, kept for now, so I don't forget adding things to the above one. also this one was made for a public repo with user committed demos) Those are my recommendations on top of the Angular Style guide:

In random order, as they pop into mind, and all are open for discussion.

- Every sample _must_ have a readme that explains at least the main goal/point for that example
  - it must be named `readme.md` and be located in the demos root.
  - the readme will be available in the demo app, next to the demo.
- Every sample _must_ be tagged for its target (beginner/immediate/advanced)
- Every sample _should_ be tagged for the group/kind
- Every sample should be in its own lazy-loaded route.
  - create with `npx ng generate module mySampleName --routing mySampleRoute --module app`
  - Makes it easy to read/reason about the sample
  - clears out eventual dependencies
  - keeps rebuild time low, when working on something
- inputs and outputs should be limited to max 5 total.
  - When there are more, the component at had has too many responsibilities
  - exceptions are possible, but _not without documenting the **why**_
- same for DI, do not inject more than 5 things.
  - when needing more, consider a service that aggregates it into 1 service
- 3trh party libs
  - must be lazy-loaded.
  - must be retained to the module that needs it.
  - should not be used at all if possible!
  - if used, **_must_** have an readme entry on _why!_
- Variable naming
  - should be sensible
  - keep all variables camelCase
- Inline arrow functions.
  - Should be used for 1-liners only.
  - Prefer assignment to a named var.
  ```typescript
  const DropOpeningSlash = (s: string) => (s.startWith('/') ? s.sclice(1) : s);
  ```

  - when longer as 1 line this is even more mandatory.
  - use sensible naming
- Restrict size of single files to max ~100 lines.
  - Makes it more easy to reason about it.
  - makes it way harder to put too much responsibilities into 1 component/service/pipe/gizmodo
  -
- prettier all the things.
- eslint all the things. (we will provide some reasonable yet rigid default there)
- I'm not sure, but perhaps demand at least a unit test? But that might scare beginners of off contributing.
- for beginners, everything in a CLI monorepo. We can have multiple projects in there. (libraries/etc)
- for experts the same, but perhaps with NX/lerna? ~~Although I do have some doubts about this. (let me explain, those things are actually tooling that has little to nothing to do with Angular, although they are related)~~
- No CSS frameworks, only plain CSS.
  - also no deviriates. we are teaching Angular, not CSS
  - by doing this, it highlight the strong CSS separation Angular already provides.
  - a set of reasonable defaults will be provided.
  - exception for when the framework is the lesson.

All of those are _guidelines_ and can be broken when there is a compelling reason to do so. However, when one of the rules needs to be broken, this needs to be **documented** inside of the demos readme.
</span>

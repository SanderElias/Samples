# Code/Style guidelines

In this document I will jot down my guiding principles for writing and architecting code.
Some of the things might be controversial, but I believe they will help to keep the codebase maintainable, readable and easy to understand.

This guide is a forever in progress document that I update from time to time.
Want the reasoning, trade-offs, and common traps behind these rules? Read the companion article: [Code/Style guidelines: the Why-Files](/blog/code-guidish-why).

> [!IMPORTANT] A note for both humans and LLMs: most items below are **code-smell triggers and heuristics**, not rigid numerical targets to game. Don't shatter cohesive code or invent awkward abstractions just to satisfy a line count or parameter cap. The one hard rule with zero wiggle room is Rule 6's ban on `ALL_CAPS` identifiers.

1. Document your code. Add comments where necessary to explain the why, not the what.
   - Use TSDoc style comments for public APIs, focusing on contracts, invariants, side effects, and intent that aren't already obvious from the TypeScript types.
     - Skip boilerplate `@param`/`@returns` descriptions that just restate the type signature.
   - Add readme files to explain the purpose of the [^code-unit].
     - Most files don't need a separate readme, but for larger code-units it helps.
   - Keep comments up to date with code changes.
   - Working on an issue? Put a link to the issue in the comment.
   - Working around a 3rd-party bug? Put a link to the bug report in the comment.
   - If you are breaking rules from this guide, explain why in a comment so future readers understand the rationale.
   - I'll add a separate article about documenting code later.

2. Follow the modern [Angular Style Guide](https://angular.dev/style-guide) as much as possible.
   - Read it, it even applies to non-Angular code.
   - When in doubt, follow it, with two intentional divergences:
     - **File suffixes vs. class names:** Keep the suffixes on **file names** (e.g. `user-card.component.ts`, `auth.service.ts`); those extensions are just a useful classification. Drop them from **class names** (`UserCard`, `Auth`) where cleaner, more functional naming is a big win.
     - **No `ALL_CAPS`:** Rule 6 overrides the Angular Style Guide wherever they disagree.

3. Keep functions and methods small and focused.
   - Aim for single responsibility principle.
   - If a function/method in production code exceeds 15-25 lines, treat it as a **code-smell trigger** to check whether it has multiple responsibilities, not a strict line-count target.
   - Don't fragment cohesive linear logic into single-use micro-helpers just to get under a number.
   - This applies to production code, not test/spec files.
   - Always use named functions.
     - When an unnamed (arrow) function is used, it should be a one-liner.
     - Avoid multi-line arrow functions unless they are exceptionally clear and concise.
     - Prefer named functions over anonymous arrow functions for better readability and stack traces.
     - Named arrow functions (`const myFunction = () => { ... }`) work just as well.

4. Keep the size of your files small.
   - When possible, make sure it fits your screen without scrolling.
   - When a production file exceeds ~150 lines, treat it as a **code-smell trigger** to consider splitting it along clear responsibilities, not a hard ceiling that forces artificial `*-helpers` junk drawers.
   - Applies to production code, not test/spec files.
   - Doesn't strictly apply to schemas either, though if a schema needs more than ~125 lines, that's still a huge smell, just a [model/schema](/blog/what-is-data) smell rather than a code one.

5. Limit the number of indentation levels.
   - Aim for a maximum of 4 levels of indentation; prefer early returns and guard clauses over deep nesting.
   - If you find yourself exceeding this, consider refactoring.
   - Deeply nested code is hard to read and understand.
   - Nested functions or classes declared inside other functions, methods, or classes **still count** toward your nesting depth. Don't reset the counter by nesting definitions; extract them instead.

6. Use meaningful and descriptive names.
   - Choose names that clearly convey the purpose of your code-unit.
   - Be consistent, use a naming convention that fits your project.
   - Don't SHOUT your variable names. (NO ALL CAPS!!!!)
     - Not even for constants. The `const` keyword already tells you it is a constant.
     - Not ever.
     - There is **no exception** to this rule.
     - Never.
     - Ever.
     - Some "conventions" (including the Angular Style Guide) say otherwise? Ignore them; they are wrong there.
     - When an external API, env var, or framework hands down an `ALL_CAPS` name, that is what it is at the boundary (you still don't have to like it); just never mint new ones of your own.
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
     - 3-5 combined is the default target. For feature or closely-knit components, prefer injecting a feature or scoped service for shared models and business logic over passing them down and up through inputs and outputs.
     - 6-7 on a **genuine, stable reusable leaf widget** is fine; prefer explicit inputs/outputs over coupling a generic widget to an unrelated app store or collapsing distinct outputs into a vague `(action)` event just to game the count.
     - When there is a high probability that 6-7 still won't cut it (extra modes, custom actions, layout variants), move to **compound components** (`ng-content`, composable directives, and a small component-scoped store) instead of bolting on more inputs and outputs.

9. Keep the number of injected dependencies (DI) low.
   - Same rationale and smell trigger as Rule 8: too many dependencies usually means too many responsibilities and higher cognitive load.
   - Aim for a maximum of 3-5 injected dependencies per code-unit.
   - If you need more, split the code-unit or introduce a cohesive facade/aggregating service (not a grab-bag service).

10. Be frugal with 3rd-party dependencies.
    - Check if [the platform](/blog/use-the-platform) already provides what you need before reaching for a library.
    - Prefer writing a small, focused piece of your own code over pulling in a dependency for something simple.
    - Keep any 3rd-party library scoped to the feature/code-unit that needs it, and lazy-load it when possible.
    - When you do add one, document the **why** (in the readme or a comment).

11. Stick to plain CSS.
    - Think of this as an extension of Rule 10: CSS frameworks, preprocessors like SCSS, and tools like PostCSS are 3rd-party dependencies too, and easily avoided nowadays.
    - Modern CSS already gives you custom properties, nesting, [cascade layers](/blog/css-specificity), and more out of the box, and Angular already provides strong component-level style isolation on top (see [Component Styling](/blog/component-styling)).

12. Automate formatting and linting.
    - Use a formatter (like Prettier or Biome) and a linter (like ESLint or Oxlint) with sensible, strict defaults across the whole codebase.
    - Let tooling enforce style and catch mechanical issues automatically, so code reviews stay focused on design and intent rather than formatting debates.
    - Enforce codebase conventions with (custom) linting rules tailored to your project's needs.
    - Integrate these tools into your CI/CD pipeline to ensure consistent enforcement across all contributions.
    - Periodically review and update the linting and formatting rules to keep up with evolving best practices and project requirements.

> [!NOTE] code-unit: this means a variable, a function, a Class, a Macro, a Decorator, a Template, a Partial, a Component, a Module, a Package, a Library, a Framework, a Service, a Microservice, a Plugin, a Middleware, a Hook, a Mixin, a Trait, an Aspect, a ... you get the idea. There are many ways to abstract code away. Choose the one that fits your language and your problem best.

## Conclusion

Following these guidelines will help you write clean, maintainable, and readable code. Remember that (aside from the no-`ALL_CAPS` rule) these are guidelines and smell triggers, not strict rules. Use your judgment, optimize for clarity and cohesion rather than mechanical compliance (see [DRY, KISS, YAGNI, ASAP](/blog/dry-kiss)), and adapt them to fit the specific needs of your project.
I will add more guidelines over time, so check back every now and then. For the full rationale behind each rule, head over to [Code/Style guidelines: the Why-Files](/blog/code-guidish-why).

## Updates

- **2026-12-20**: Framed guidelines as smell triggers (for humans and LLMs), tightened existing rules (including feature/scoped services in Rule 8), added Rules 9-12 (DI, 3rd-party deps, plain CSS, tooling), linked [the Why-Files](/blog/code-guidish-why) and related articles, and removed the old draft notes.

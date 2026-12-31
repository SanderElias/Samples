# Code/Style guidelines: the Why-Files

So, you read [Code/Style guidelines](/blog/code-guidish) and thought: _"Okay, nice list, Sander. But why?"_

Good question! The guide itself is short on purpose. I want it to be something you can scan in two minutes, or hand to an LLM without blowing half its context window. The downside of keeping it terse is that there is barely any room to explain the _why_. And without the _why_, guidelines tend to fail in two predictable ways:

- Humans ignore them because they look like arbitrary personal taste.
- LLMs (and overly literal humans) follow them so blindly that they make the code _worse_ just to hit a number.

So here is the longer version: the reasoning behind each rule, where it actually bites in practice, and when it is fine to bend it.

## Wait: why "smell triggers" instead of strict rules?

I originally wrote the guide before LLMs were a real thing in day-to-day coding. I wrote it for humans, trusting that when you read "keep functions around 15-25 lines", you understand it as _"if this thing is getting long, maybe pause and see if it is doing too much."_

LLMs don't read it like that. Give an LLM a number without context and it will gladly chop a clean 35-line sequence into five tiny functions that are each called once, or shove six unrelated parameters into a grab-bag `config` object just to claim it only takes one.

Most of the numbers in the guide are there to make you stop and look, _not_ to be gamed. If you checked, and the code is genuinely clearer as-is, leave it alone. (And if you are breaking a guideline on purpose, drop a quick comment explaining why.)

The one exception is Rule 6's ban on `ALL_CAPS`. That one _is_ a hard rule. We'll get to that.

## 1. Document the _why_, not the _what_

Your code already tells me _what_ it does. If it doesn't, the fix is almost never a comment explaining the syntax; it's better naming or simpler code.

> [!NOTE] **simpler code**, Hah! That's an enigma by itself. With simple code, I mean code that is easy to read, understand and reason about. It turns out that it's darn hard to write simple code. Even experienced developers struggle with it. Also, it's even harder to maintain simplicity as the codebase grows and evolves.

What your code can _never_ tell me is _why_:

- Why is this weird-looking guard clause here?
- What assumption does the caller have to respect?
- What side effect happens when I call this?
- Why on earth are we doing this ugly hack?

If you are working around a 3rd-party bug or fixing a specific issue, put the link right in the comment. Six months from now, someone (very possibly future you) is going to stare at that hack and wonder if they can delete it. With a link, they can check in ten seconds whether the bug got fixed upstream. Without it, the hack lives in your codebase forever.

Same thing for **TSDoc**: TypeScript already tells me the types. Writing `@param id The user id` above `getUser(id: string)` doesn't help anyone, and it quietly goes stale the moment someone renames a parameter. Use TSDoc for contracts, invariants, and side effects that the type system can't express.

For larger code-units (a feature folder, a subsystem, or a library), a short **README** pays for itself fast. Most single files don't need one, obviously. For bigger units, though, a 10-line README gives a newcomer (or an LLM) a 30-second map of what the unit owns, how the pieces fit together, and what _not_ to put in there before they start opening individual files.

And if you intentionally break a rule from the guide, say so in a comment. Otherwise the next person (or agent) who opens the file will "clean it up" right back into the problem you just solved.

## 2. Follow the modern Angular Style Guide (mostly)

Even if you are not writing Angular, picking a solid, modern style guide saves you from hundreds of tiny, pointless decisions. When every file follows the same conventions, jumping into an unfamiliar part of the codebase takes way less energy.

I do have two deliberate differences with the modern [Angular Style Guide](https://angular.dev/style-guide):

- **Keep suffixes on file names, drop them on class names.**
  File suffixes like `user-card.component.ts`, `auth.service.ts`, or `bookmark.model.ts` are not boilerplate to me; they are a _classification_. They make folder trees easy to scan, make quick-open search in your editor way nicer, and let tooling match file types with simple globs.
  Inside the code, though, dropping `Component` or `Service` from class names (`UserCard`, `Auth`, `LibraryStore`) is a big win. It pushes you toward functional names that describe what the thing _does_ instead of repeating framework plumbing everywhere.
- **No `ALL_CAPS`.**
  Yes, the style guide disagrees in places. They are wrong there. (See Rule 6.)

## 3. Keep functions small (15-25 lines) and give them names

Nothing magical happens on line 26. The 15-25 line mark is just where a function usually starts doing two or three different things, mixing high-level orchestration with low-level details, and becoming annoying to test.

That doesn't mean you should blindly slice a clean, linear 35-line workflow into five single-use helpers. Jumping up and down a file to read five 7-line functions that are only ever called in one straight line is _harder_ to read, not easier. Split when you find a real separate responsibility, not just to get under a number.

And this is about production code, _not_ test or spec files. Tests should be boring, explicit, and easy to read from top to bottom when one fails at 16:55 on a Friday.

About **named functions** (and keeping anonymous arrows to one-liners):

```ts
// hard to scan when this grows past one line
const active = bookmarks.filter(b => !b.deletedAt && b.url.startsWith('https://') && ...);

// reads like a sentence, and shows up by name in stack traces
const active = bookmarks.filter(isActiveBookmark);
```

Giving a function a name forces you to state _what_ it does, keeps the calling code readable, and gives you actual names in stack traces instead of a stack full of `(anonymous)`. Named arrow functions (`const isActiveBookmark = ...`) are completely fine here too, and an occasional short, crystal-clear multi-line arrow (like a two-line object mapper) is nothing to lose sleep over. Just don't bury a whole block of business logic inside an unnamed callback.

## 4. Keep files small (~150 lines)

Human working memory is tiny. When a file fits on your screen (or close to it), you can understand the whole thing without scrolling back and forth trying to remember what was on line 12.

Again: smell trigger, not a hard ceiling. Don't create a `misc-helpers.ts` junk drawer just because a cohesive file hit 170 lines. Two tightly coupled 85-line files that ping-pong back and forth are worse than one clean 170-line file.

Tests and specs are exempt here too. **Schemas** are a bit of a special case: the code-file rule doesn't really apply to them, _but_ if you need more than ~125 lines to describe a single schema, that is still a huge smell. It is just a [data/model](/blog/what-is-data) smell rather than a code one.

## 5. Limit indentation levels (max 4)

Every level of nesting adds another condition you have to hold in your head: _"Okay, I'm in this loop, when `item` exists, unless it's archived, and only if..."_ Past 4 levels, most of us lose track of what is true in the `else` branch, and bugs love hiding right there.
Remember: this is a guideline, not a hard rule. Sometimes a fifth, or even sixth level of indentation is unavoidable, but it should always trigger a careful review of the surrounding code. Be mindful of readability and consider refactoring if the nesting becomes too deep.

Early returns and guard clauses clear the edge cases out at the top and keep the main flow flat on the left.

One thing I see people do to "fix" this: declaring helper functions or classes _inside_ other functions, methods, or classes. That doesn't reset the counter! Nested definitions still count toward your indentation depth, and worse, they quietly close over outer variables. Pull them out to module scope so their inputs are explicit and the code stays flat.

## 6. Meaningful names (and why NO `ALL_CAPS`)

Good names do more for readability than any comment ever will. Spend the extra ten seconds picking a name that actually says what the code-unit is for.

Now, about the `ALL_CAPS` rant. Yes, I'm completely serious, and there _is_ an actual reason behind it:

`SCREAMING_SNAKE_CASE` is a leftover from 1970s C `#define` macros. Those macros had no scope, no type safety, and did raw text replacement that could silently wreck your code. Shouting their names was a genuine warning sign.

In modern TypeScript and JavaScript, we have `const`. The keyword already tells both the compiler and the reader that it won't be reassigned, and your editor tells you the type and value on hover. Writing `MAX_RETRIES` instead of `maxRetries` doesn't add safety; it just shouts a boring config number louder than the actual logic around it.

> [!NOTE] When an external API, env var, or framework hands you an `ALL_CAPS` name (like `CI`, `'AES-GCM'`, or a framework token), that is just what it is at the boundary. Use it there, grumble a little if you like, and never invent new ones of your own.

## 7. Prefer composition over inheritance

Inheritance asks you to design the "right" class hierarchy up front, right at the moment you know the _least_ about the problem. Six months later, a new requirement cuts straight across two branches of your hierarchy, and suddenly your base class is full of boolean flags and hooks nobody dares to touch.

Composition keeps things small and flexible: small components, `ng-content`, composable directives, `hostDirectives`, plain functions. You combine the pieces you need, swap them out independently, and test each piece without dragging a whole parent chain along.

## 8. Keep inputs, outputs, and parameters low (3-5 combined)

This is usually the rule that gets the most pushback. I hear you thinking: _"Wait... 3 to 5 inputs **and** outputs, combined?! Even on a UI component?!"_

Yep. And the reason it feels tight is the exact reason it works.

### Why so low (and why count outputs too)?

Inputs, outputs, and parameters are the public API of your code-unit. Every one you add has a real cost on _both_ sides of the boundary:

- **At the call site:** More parameters mean more things every caller has to look up, remember in the right order, and keep in sync. We have all seen a call like `renderCard(item, true, false, true)` and had zero clue what the third boolean does without jumping to the definition.
- **Inside the unit:** Parameters rarely sit still; almost every extra input adds conditionals inside your code. Five optional flags don't create 5 cases; they create up to `2^5 = 32` combinations. Worse, many of those combinations are nonsensical or untested (what happens when `compact`, `showFullDescription`, and `isEditing` are all `true` at the same time?).
- **Why outputs count too:** Outputs aren't "free." Every output pushes a decision back up onto the parent. If a component fires `(save)`, `(cancel)`, `(delete)`, `(tagAdded)`, `(tagRemoved)`, and `(share)`, it isn't a neat self-contained unit; it's leaking its entire internal workflow into its parent template.
- **Stopping "just one more flag" creep early:** Nobody sits down on Monday morning and designs a component with 14 inputs. It starts with 3. Next sprint someone adds `[hideHeader]`. The sprint after, `[compact]`. Then `[allowDelete]`, `[deleteLabel]`, and `(beforeDelete)`. Every single PR looks tiny and harmless ("it's just one optional input!"), and six months later you own an unmaintainable Swiss Army knife nobody dares touch. The 3-5 threshold exists to sound the alarm at #6, while refactoring is still cheap, instead of at #14 when it's too late.

### What about grouping things into an object?

TypeScript doesn't have named parameters, so objects are often great, _when they are real_:

- Passing a cohesive **domain/value object** (like `createBookmark(draft: BookmarkDraft)` instead of six loose strings) is completely fine. Better, even: it represents a real concept and stops argument-order bugs.
- Passing an **optional options bag** is fine when all the grouped fields are related, optional, and the object itself is optional.
- What I'm pushing back on is cheating the rule by shoving six unrelated required arguments into a grab-bag `config` or `params` object. That doesn't lower complexity; it just sweeps it under a rug.

### And for UI components?

When a UI component grows past 5 inputs/outputs, stop and check if you are missing one of these:

1. **A shared feature or scoped service ([hierarchical DI](/blog/hierarchical-di)):** Most components in an app aren't mythical ["dumb presentational components"](/blog/dumb-and-dumber). Apps are built around features, and a feature has models (and sub-models) tied to it. Passing those models down via inputs and bubbling actions back up via outputs is just noisy plumbing. Injecting a feature service, or adding a small scoped store for a handful of closely-knit components with the business logic abstracted into it (see [Stating the state of state](/blog/state-of-state)), keeps things as simple as possible and drops input/output counts dramatically. Even in a list, passing just an `id` and letting the child pull what it needs from the feature service beats drilling a whole hydrated data tree down from a bloated parent.
2. **Composition (`ng-content`):** Instead of configuring every button and flag from the outside, project the variable parts:

   ```html
   <!-- 7 inputs/outputs, and every new button adds two more -->
   <app-card
     [bookmark]="item"
     [showEdit]="canEdit"
     [showDelete]="canDelete"
     [deleteLabel]="'Remove'"
     (edit)="onEdit($event)"
     (delete)="onDelete($event)"
     (share)="onShare($event)"
   />

   <!-- 1 input, and the parent owns whatever actions it needs -->
   <app-card [bookmark]="item">
     <button (click)="onEdit(item)">Edit</button>
     <button (click)="onDelete(item)">Remove</button>
   </app-card>
   ```

3. **A domain model:** Pass `[bookmark]` instead of `[url]`, `[title]`, `[description]`, and `[tags]`.
4. **Two-way `model()`:** One `model()` instead of a separate `[open]` input and `(openChange)` output.

Now, here is the trap if you treat 3-5 as a hard cap on UI components: some shortcuts to "get under 5" are actually _worse_ than having 6 clean inputs/outputs.

- Don't couple a **generic, standalone reusable widget** (like a date picker or combobox meant to work across features) to an unrelated app/feature store just to hide inputs. Now you can't reuse it elsewhere, or even put two of them on the same page with different data.
- Don't merge clear outputs like `(edit)`, `(delete)`, and `(open)` into a single vague `(action)` event plus a giant `switch` statement just to shrink the count.

So here is the practical line I use for UI components:

- **3-5 combined** is the default target (and easy to hit for feature components when models live in an injected feature/scoped service).
- **6-7 on a genuine, stable leaf widget** (like a reusable tag picker or combobox) is fine, as long as the surface is cohesive and stable.
- **High probability that 6-7 still won't cut it** (extra modes, custom headers/actions, layout variants coming down the road): that is your cue to switch to [**compound components**](/blog/compound-components) (`ng-content`, composable directives, and a small component-scoped store shared by those closely-knit parts) instead of bolting on input #8, #9, and #10.

> [!TIP] Compound components are overkill for a simple leaf widget, and a lifesaver the moment a component starts turning into a Swiss Army knife.

## 9. Keep injected dependencies (DI) low (3-5)

Injected dependencies are just inputs that happen to live inside the class instead of on the template.

If a component or service injects 8 or 10 things, it is almost always doing too much orchestration in one place, and writing a unit test for it turns into 60 lines of mock setup before you even reach the first `expect`.

Same fix as Rule 8: split the code-unit, or introduce a cohesive facade service that owns one real workflow (scoped to the right branch with [hierarchical DI](/blog/hierarchical-di)). Just don't build a "grab-bag" `AppServices` facade that re-exports eight unrelated services under one roof. That is the exact same rug-sweeping trick as a `params` object.

## 10. Be frugal with 3rd-party dependencies

Every package you install comes with a bill you keep paying: bundle size, transitive dependencies, breaking upgrades, security advisories, and someone else's mental model leaking into your app.

Before you `pnpm add` anything:

- Check if [the platform](/blog/use-the-platform) already has it (`<dialog>`, `Intl`, `Web Crypto`, `IndexedDB`, `DOMParser`, `structuredClone`, and plenty more).
- If 20 lines of your own focused code solves your exact problem, owning those 20 lines is usually way cheaper than adopting a library built for 50 edge cases you don't have.
- When a library _is_ genuinely worth pulling in, keep it scoped to the feature that needs it, lazy-load it when you can, and document **why** it is there so future you knows whether it is still earning its keep.

## 11. Stick to plain CSS

Think of this as Rule 10 applied to styling. Preprocessors like SCSS, CSS-in-JS, and utility frameworks solved very real problems ten years ago. Today, they are mostly extra 3rd-party dependencies, build steps, and dialects you don't actually need.

Plain modern CSS already gives you custom properties, native nesting, `@layer` (see [CSS specificity](/blog/css-specificity)), container queries, `:has()`, and modern color functions right in the browser. Add Angular's built-in component style isolation on top (see [Component Styling](/blog/component-styling)), and you get simpler builds, cleaner DevTools debugging, and styles that will still work years from now without a migration.

## 12. Automate formatting and linting

Humans are terrible at formatting consistently, and code review time is way too valuable to spend arguing over quotes, trailing commas, or import order. Let Prettier/Biome and ESLint/Oxlint handle all the mechanical stuff automatically. Running them in CI matters just as much as running them in your editor: not every contributor (or coding agent) has the same editor plugins configured, so CI guarantees every contribution is held to the exact same bar before it gets merged.

Even better: when your team settles on a convention, turn it into a lint rule if you can. Automated feedback at save-time beats leaving the same review comment ten times, and keeps reviews focused on design and intent. Just revisit your rules every now and then so they keep up with the platform instead of enforcing habits from five years ago.

## Conclusion

All twelve rules in [Code/Style guidelines](/blog/code-guidish) are really pointing at the same thing: **keep cognitive load low, and be nice to the next person who has to read and change your code** (whether that person is a colleague, future you, or an LLM).

Keep the main guide handy as the short version, keep [DRY, KISS, YAGNI, ASAP](/blog/dry-kiss) in the back of your head for balance, and use your judgment. Rules are there to help you think, not to think _for_ you.

I want to believe the truth is out there, and I'm sure it isn't written in `ALL_CAPS`.


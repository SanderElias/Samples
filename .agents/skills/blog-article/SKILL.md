---
name: blog-article
description: "Use when drafting, redacting, reviewing, or polishing blog articles in articles/*.md in this repo: preserving Sander's voice, avoiding AI-isms (no em-dashes), checking for omissions and weighting, grounding snippets in real Samples repo demos, verifying Angular 22 code accuracy, and running pre-publish reviews. Keywords: blog, article, redact, review article, draft, articles/*.md, writing, proofread, em-dash, tone, copyedit."
---

# Blog Article Authoring and Redacting

Use this skill whenever drafting, editing, redacting, or reviewing blog posts under `articles/*.md` in this repository.

## Voice and Style Rules

- **No em-dashes (`—`).** People associate them with AI-generated writing. Use colons, commas, parentheses, semicolons, or clean sentence breaks instead.
- **Preserve the author's voice.** Keep the tone conversational, practical, slightly dry/self-deprecating, and direct. Keep punchy asides and lived-in anecdotes intact; never flatten them into generic tech-blog prose.
- **Light copyediting, not rewriting.** Fix spelling, grammar, punctuation, and occasional Dutchisms (e.g., *more as* -> *more than*, *for myself* -> *personally*, *deduct* -> *deduce*, *of* -> *or*) while keeping phrasing and rhythm close to what the author wrote.
- **GFM and repo Markdown conventions:**
  - Strikethrough uses double tildes: `~~text~~`.
  - GitHub-style callouts (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, etc.) are supported via `src/app/blogs/parser.ts`. Use them sparingly and avoid stacking two alerts back-to-back.
  - Registered code fence languages in `src/app/blogs/parser.ts`: `ts`/`typescript`, `js`/`javascript`, `html`, `css`, `plaintext`, and `mermaid`.

## Grounding in This Repository

- **Mine real samples before inventing toy examples.** Search `src/app/` and `projects/` for existing demos that illustrate the point, and adapt them into terse snippets rather than making up unrelated components.
- **Link demos and source when referencing repo samples.** Pair internal route links with GitHub source links, e.g.:
  `[/resizePanel](/resizePanel) ([source](https://github.com/SanderElias/Samples/tree/main/src/app/resizable-panels))`.
- **Cross-link existing blog posts** in `articles/` using `/blog/<slug>` where relevant (check `articles/articleList.json` for slugs and `published` status).
- **Angular 22 snippet conventions:**
  - Prefer `inject()`, signals (`signal()`, `computed()`, `model()`, `input()`, `output()`), and `#private` fields.
  - Use `@Service({ autoProvided: false })` for component-scoped services (add a short `[!TIP]` noting `@Injectable()` for earlier Angular versions when introducing it).
  - Avoid repeating `changeDetection: ChangeDetectionStrategy.OnPush` boilerplate on every `@Component` in Angular 22 examples unless change detection is the topic.
  - Keep code snippets terse and proportional to the concept being taught.

## Structure and Heading Hygiene

- **Heading depth is a smell check, not a hard ban.** Prefer staying within 3 levels (`#` -> `##` -> `###`). When a 4th level (`####`) or nested numbering (`2 -> 1, 2 -> 3`) creeps in, pause and check whether a list outgrew its section or a secondary topic got over-weighted. Often promoting a supporting topic to an unnumbered `### Bonus: ...` or a `[!NOTE]` cleans up the flow.
- **Check weighting and payoff.** Make sure the space a sub-topic gets matches its importance to the thesis, and watch for patterns introduced mid-article that never pay off in the final example.

## The Redacting Loop

During a redacting session on an open article, follow this collaborative loop instead of rewriting everything in one shot:

### 1. Working rules during redaction
- **Skip git unless explicitly asked.** Just read and edit the open file directly.
- **Don't overwrite unasked.** When asked to review, check, or think through a change, report findings and propose wording first; wait for confirmation before making structural edits.
- **Ask when in doubt.** If intent, framing, or section placement is ambiguous, ask a concise question instead of guessing.

### 2. Review pass (separate concerns clearly)
When reviewing a draft or a round of edits, organize feedback into distinct buckets:
1. **Omissions and reader blind spots:** Ask what an experienced Angular developer will immediately wonder (*"Wait, what about X?"*). For each omission, recommend whether it belongs as a 1-2 sentence `[!NOTE]`, a bullet in **Gotchas and trade-offs**, or should stay out of scope.
2. **Structure and weighting:** Flag missing cross-references (e.g., referencing a class or section that was removed), lopsided sections, or nested headings that muddy the outline.
3. **Code and technical audit:** Mentally compile every snippet against Angular 22 and TypeScript:
   - `ng-content` selectors (`select="[attr]"` vs. `select="tag"`) match the caller usage snippet.
   - Aliased service methods (`toggle = this.svc.toggle`) won't lose `this` binding (arrow function on service or direct `svc.toggle(...)` call).
   - Signal reads in templates include `()` (especially in `@for (item of items(); ...)`).
   - Custom comparators (`toSorted`) sort in the intended direction and guard empty keys.
   - Decorator options are valid Angular (e.g., `@Injectable` does not accept `providers`).
   - Host event handlers and template click bindings don't double-fire the same toggle.
   - Names, selectors, and APIs stay consistent across snippets in the same article.
4. **Typos, grammar, and Dutchisms:** List exact line links and keep the author's tone intact.

### 3. Final pre-publish pass
Before the user commits or publishes:
- Re-read the entire file top to bottom.
- Verify zero `—` characters remain.
- Confirm code snippets, heading outline, callout rhythm, and internal/GitHub links are all clean.
- Call out any tiny optional micro-nits separately so the author can ship as-is or apply them quickly.
- Remind the user when ready to commit/publish (never run `git commit` or `git push`).

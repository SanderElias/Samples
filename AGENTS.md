# Repository Instructions

Single source of truth for AI assistants (Antigravity, GitHub Copilot, and other agents) working in this repository.

## Build, test, and lint

**Package manager:** `pnpm` (required — do not use npm or yarn).

**Build libraries first** (required before serving, building, or testing the app — TypeScript path mappings resolve `@se-ng/*` to `dist/se-ng/*`):
```bash
pnpm build.lib
```

**Dev server** (port `4204`, starts `blogMetaServer` automatically via Wireit):
```bash
pnpm start
```

**Tests** (Vitest via `ng test`, plus Node test runner for scripts and signal utils):
```bash
# Run all samples tests once (no watch)
ng test samples --watch=false

# Single-project run with V8 coverage
ng test samples --watch=false --coverage

# Run a specific library's tests
ng test "@se-ng/signalUtils"

# Node-native test runner for signal utils (Wireit-managed)
pnpm ntest

# Node-native test runner for repo scripts
pnpm test:scripts

# Playwright smoke test
pnpm e2e:smoke
```

**Lint & format:**
```bash
ng lint
pnpm prettier --write <file>
```

Coverage output goes to `coverage/<project>/index.html`. See `TESTING.md` for troubleshooting `ng test` non-zero exit codes and `c8` coverage ignore syntax (`/* c8 ignore next */`).

## Wireit orchestration

Many `package.json` scripts (`start`, `build.lib`, `build.samples`, `build.deploy`, `ntest`, `snapshots`, `start.slido`, `start.lazy`, `deploy.local`, etc.) are orchestrated by **Wireit** (configured under `package.json -> wireit`).

- Always run Wireit-managed tasks via `pnpm <script>` (or `pnpm run <script>`) so dependency graphs and `.wireit/` caches are respected.
- Check the `wireit` block in `package.json` before modifying build, test, or CI commands, and verify `files` / `output` globs stay accurate when adding new inputs or build outputs.

## Architecture

Angular **v22** monorepo orchestrated by Wireit:

- **`src/`** — main `samples` application. All routes use lazy-loaded standalone components via `loadComponent`. No `NgModule`s.
- **`projects/se-ng/`** — local publishable libraries (`@se-ng/observable-hooks`, `@se-ng/observable-utils`, `@se-ng/swapi`, `@se-ng/let`, `@se-ng/signal-utils`, `@se-ng/headless-ui`). Built to `dist/se-ng/`. Run `pnpm build.lib` before compiling or starting apps.
- **`projects/` (other)** — additional apps/experiments (`slido`, `extreme-lazy-test`, `simple-injector`, `folderCrud`, etc.).
- **`db.json`** — mock REST API via `json-server` on port `3003`.
- **`articles/`** — Markdown blog posts scanned by `scripts/blogScan.ts` at build time.
- **Zoneless** — Zone.js is disabled (`// import "zone.js"` in `app.config.ts`); the app relies on signal-based reactivity and manual change detection.

## Key conventions

### Change detection
- **`ChangeDetectionStrategy.Eager`** is the default for most new components (Angular v22).
- **`ChangeDetectionStrategy.OnPush`** is used for performance-sensitive components (e.g., `big-data`).
- OnPush-safe components should be driven by signals, `computed()`, `model()`, `input()`, or the `async` pipe. Treat timer, DOM, `NgZone`, and manual subscription-heavy components as review-only unless refactored to reactive state first.

### Dependency injection
- Always use `inject()`, not constructor parameter injection.

### Signals & class state
- `$`-prefixed properties are derived/computed signals (e.g., `$user = computed(...)`).
- Private class state uses ES2022 private fields (`#field`), not TypeScript `private`.

### Standalone components & routing
- All components are standalone (no `NgModule` declarations).
- Lazy-loaded via `loadComponent` in `routes.ts`. Route-level components are often `export default class`.

### TypeScript & imports
- `import type { ... }` enforced by ESLint (`@typescript-eslint/consistent-type-imports`).
- Import order enforced by `eslint-plugin-simple-import-sort`: external packages → parent-relative (`../`) → sibling-relative (`./`).
- Unused imports are an ESLint **error** (`unused-imports/no-unused-imports`).

### Formatting (Prettier)
- Single quotes, no trailing commas, 2-space indent, 80-char print width, `arrowParens: "avoid"`.

### Libraries (`@se-ng/*`)
- Each library exposes its public surface through `src/public-api.ts`; update it when adding exports.
- `public-api.spec.ts` verifies that `public-api.ts` stays in sync with `API.json`.
- Publish with `pnpm publish.libs` (runs `scripts/bump-and-publish.mjs`).

## Reference files & workflow notes

- **`TESTING.md`** — canonical testing & coverage troubleshooting guide. Consult before suggesting test or CI changes.
- **`package.json` & `angular.json`** — consult before suggesting build, script, or CI changes, and report which files were checked.
- **`.agents/skills/angular-developer/` & Angular CLI MCP** — authoritative Angular v22 style and API references.
- **Indexed search**: If a `jcodemunch` index tool is available in your session, prefer querying it before rescanning the full repository.
- **Git commits & pushes**: Do not run `git commit` or `git push` (they require interactive SSH key signing/auth). Inform the user when changes are ready to be committed or pushed.
- Ask for confirmation before modifying CI workflows.

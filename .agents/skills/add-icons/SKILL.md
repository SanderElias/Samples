---
name: add-icons
description: "Use when adding or refining SVG icons in this repo: updating the inline sprite in src/index.html, syncing assets/icons-sprite.svg, registering new [!ICON] blog markers in src/app/blogs/parser.ts, showcasing icons in articles/icons.md, and tuning icon colors for light and dark mode. Keywords: add icon, icon sprite, svg symbol, menu icon, close icon, blockquote icon, icon showcase, icon preview, icon colors, light mode contrast."
---

# Add SVG Icons

Use this skill when working on the workspace-wide SVG icon system in this repository.

## Scope

This repo uses an inline SVG sprite for runtime rendering and a mirrored external sprite for documentation and reuse. The system serves multiple consumers: blog callout markers such as `[!TIP]` are currently the primary use case, but the sprite is available for any workspace-wide icon needs.

Primary files:
- `src/index.html` — authoritative inline SVG sprite and icon CSS variables.
- `assets/icons-sprite.svg` — external sprite mirror; keep it synchronized.
- `src/app/blogs/parser.ts` — icon registry for `[!ICON]` blog callout markers.
- `articles/icons.md` — workspace icon showcase and demo surface.
- `src/app/blogs/blogs.component.css` — blog callout icon size/layout constraints (44px × 44px).

## Conventions

### Naming

- Sprite symbol IDs use lowercase kebab style: `icon-tip`, `icon-menu`, `icon-close`.
- Markdown marker names in `parser.ts` use uppercase keys: `TIP`, `MENU`, `CLOSE`.
- Runtime resolution depends on `iconName.toLowerCase()` in the parser, so marker names and symbol IDs must stay aligned.

### Geometry and style

- Use native `viewBox="0 0 24 24"` integer or quarter-pixel coordinates — **never** import scaled artboard paths with transforms like `scale(0.3887)` or `translate(-268, -209)` (they lose stroke consistency and blur at 14–16px).
- Follow the unified **rounded duotone** set style:
  - Primary stroke weight: **`1.75`** (`1.5`–`1.6` for secondary internal details/rays, `1.85`–`2.1` for crisp inner `!`/`i`/`×` glyphs) with `stroke-linecap="round"` and `stroke-linejoin="round"`.
  - Soft duotone fill wash on main shapes (`fill-opacity="0.14"` to `"0.18"`) rather than heavy solid flat fills, so every icon shares the same optical weight.
  - Color roles:
    - `--icon-color` for the primary glyph or main shape fill/stroke
    - `--icon-accent-color` for outer frames, containers, rays, and secondary accents
    - `--icon-contrast-color` reserved for any high-contrast detail placed over a solid fill
- Give each callout icon a **distinct outer silhouette** (`bulb`, `triangle`, `squircle`, `circle`, `speech bubble`) so callouts stay scannable without relying on color alone.
- **Stroke-cap clearance rule**: when placing rays, badges, or inner glyphs near an outer shape, account for `half-stroke + round cap` (`~0.85px` on each stroke) and leave at least **`1.4`–`1.5px` of actual visual air gap** so round caps never kiss or overlap the main outline.
- Existing icons read relatively large inside the 24×24 box (`~18`–`20px` footprint) and must still read cleanly down to `15px` (sidebar draft icon) as well as `36`–`44px` (callout icons).

### Color behavior

Global fallback defaults live in `src/index.html`, while the blog overrides them inside `se-blogs` in `src/app/blogs/blog-themes.css` (and per-callout semantic colors live under `blockquote:has(use[href='#icon-...'])` in `src/app/blogs/blogs.component.css`).

**Watch out for dark-mode perceptual brightness on large icons:** high-luminance text tokens like `--cyan-3` (`~10.4:1`) work well for small inline `<code>`, but glow way hotter than `--pink-5` or `--violet-3` when used on a 36–44px duotone icon. Step luminous dark-mode icon hues down 1–2 Open Props stops (e.g., `--blog-note: light-dark(var(--cyan-9), var(--cyan-5))`) so every icon sits at the same optical weight.

Keep global fallbacks in `src/index.html` intact for non-blog demos, and update `src/app/blogs/blog-themes.css` (including the `classic` override) if a new semantic icon token is added.

## Workflow

### 1. Register the marker (if using blog callouts)

If this icon is for blog callout markers (`[!ICON]`), add the uppercase icon key in `src/app/blogs/parser.ts`.

Example:

```ts
const icons = {
  TIP: '💡',
  MENU: '≡',
  CLOSE: '✕'
};
```

The emoji is only a fallback hint; actual rendering uses the SVG symbol.

If this icon is not for blog markers, skip this step.

### 2. Add the symbol to the runtime sprite

Add a `<symbol>` in `src/index.html`.

Checklist:
- `id="icon-..."`
- `viewBox="0 0 24 24"`
- use repo color variables
- keep the icon visually full enough to match existing symbols

### 3. Sync the external sprite mirror

Copy the same symbol into `assets/icons-sprite.svg`.

Do not leave `src/index.html` and `assets/icons-sprite.svg` out of sync.

### 4. Add to the showcase (if needed)

Update `articles/icons.md` with previews to showcase the icon:
- if this icon is for blog markers, add a blockquote such as `> [!MENU] ...`
- add a direct SVG preview using `<use href="#icon-menu">`

If the icon is for a different use case, document it in the relevant source file or README instead.

### 5. Preserve separate blockquotes in the showcase

When adding blockquotes to `articles/icons.md`, keep adjacent callouts visually separate. Do not rely on blank lines if markdownlint rejects them. Use HTML comments between blockquotes:

```md
> [!NOTE] a note
<!-- -->
> [!TIP] a tip
```

### 6. Validate

Minimum checks:
- confirm parser key matches the symbol ID
- confirm the article preview renders the new icon
- confirm the icon does not look undersized beside `tip`, `warning`, and `note`
- run diagnostics on changed files

Broader checks when needed:
- `pnpm build.lib`
- `ng test samples --watch=false`
- `ng lint`

### 7. Preview live

Once changes are in place, start the dev server:

```bash
pnpm start
```

Then visit the live blog/icon showcase to preview your work:

```
http://localhost:4204/blog/wbc1c3mJqnuDlymf
```

This page displays all workspace icons in their actual rendering context, including blockquote markers and direct previews. Use this to verify light/dark mode contrast, visual scale relative to other icons, and any interactive behavior.

## Visual review guidance

When a new icon feels too small, do not increase the outer SVG size. Increase the visual footprint inside the 24x24 box instead:
- expand outer circles/frames closer to the edges
- reduce empty padding
- lengthen strokes where appropriate
- keep stroke weights consistent before making them heavier

Example from this repo:
- `icon-menu` was improved by expanding the outer panel and stretching internal lines outward.
- `icon-close` was improved by increasing the ring radius and enlarging the cross.

## Pitfalls

- Lowercase symbol IDs and uppercase parser keys are easy to mismatch.
- Symbols without `viewBox` or with excessive padding render inconsistently.
- External sprite usage may not inherit CSS variables in all browsers; inline sprite is more reliable for themed colors.
- Documentation preview can drift from runtime if `articles/icons.md` does not mirror color token overrides.
- Markdown blockquotes can accidentally merge into one large quote if separators are removed.

## Done Criteria

A new icon is complete when:
- both sprite files contain the same symbol
- light and dark mode colors remain legible
- the icon reads at the same visual scale as the rest of the set
- it is documented or previewed in the relevant location (e.g., `articles/icons.md` for blog markers, or inline comments if for a different consumer)
- if it is a blog marker, it renders via `[!ICON]` in parsed blog markdown

# Design

A quiet terminal manuscript after [ascii.rest](https://ascii.rest): one
monospace voice, ink on pale paper, 1px dotted rules instead of boxes, motion
made only of glyphs. "No-Limit Edition", without losing elegance.

All of it lives in `assets/css/tui-patch.css` (tokens, components, E-Ink) on
top of the archie base; see AGENTS.md for where the markup comes from.

## Tokens

| token        | light     | dark      | use                                        |
|--------------|-----------|-----------|--------------------------------------------|
| `--paper`    | `#f5f6f7` | `#131518` | ground                                     |
| `--ink`      | `#1e2125` | `#e8ebef` | titles, link hover block                   |
| `--text`     | `#3b4149` | `#c3c9d1` | body                                       |
| `--muted`    | `#5f6873` | `#8c95a1` | meta, nav                                  |
| `--well`     | `#eceef0` | `#1a1d21` | code / pre background                      |
| `--rule`     | `#b9bec5` | `#3b4048` | dotted rules, faint glyphs                 |
| `--spot`     | `#a2c2a1` | `#a2c2a1` | the one colour (sage), as a fill only      |
| `--spot-ink` | `#4a7449` | `#a2c2a1` | the same hue where it is read as text      |

- The spot colour marks "you are here" and life: current tab block (ink text
  on it), cursor, reading progress, prompt underline, the NoLE cube's right
  face, water and sparks in the ASCII scenes. Nothing else gets colour.
- Tokens are mapped onto archie's `--color-*` names; dark overrides need
  `html[data-theme="dark"] ...` selectors to beat archie's dark.css.
- Code highlighting (chroma.css) is monochrome from the same tokens.

## Type

- `--mono`: LXGW WenKai (CJK only, via `unicode-range`) then Paper Mono
  (static/fonts, OFL). One face for everything; no external font services.
- `html` 15px; letter-spacing 0; headings wrap safely.
- Annotations use `--hand-font`.

## Layout

- One centred column: `--measure: 800px` text plus `--gutter` each side
  (`--page`), shared by masthead, content and footer.
- Breakouts: the home cover's ASCII cube, mermaid figures (up to 1100px).
- TOC is a fixed overlay; at >=1360px it docks into the right gutter.
- The header never moves between pages: same height on every page, menu pages
  (home, blog, clippings, archive, about, tags) have no `cd ..`, and their
  titles share one baseline. `scrollbar-gutter: stable`.
- Breakpoint 720px: menu wraps, TOC launcher bottom-left.

## Components

- Masthead: `elonnzhang@<space>$ ▾` prompt with spot underline and a blinking
  block cursor; lowercase nav on the right; `light/dark` as text.
- Links: dotted underline in body text; on hover they invert into a solid ink
  block. Lists are unframed rows split by dotted rules, ISO dates
  (`YYYY-MM-DD`) in a fixed column.
- Tables: horizontal rules only. Code: `--well` block, no border.
- Footer: one-line colophon above the ASCII tide.

## Motion (all glyphs, never layout)

- `nole-flow.js` (home): the NoLE cube's top face ripples, a glint sweeps,
  the pointer heats it, clicks send waves.
- `ascii-fx.js` (every page): titles decode out of noise, nav/footer links
  scramble on hover, the footer rule is a rolling dot tide, the home note
  count rolls up.
- `shanshui.js` (articles, >=1360px): 高山流水 in the gutters, after 伯牙 and
  钟子期. Left: ranges, pines, pavilion, cloud, waterfall, 子期 by a campfire.
  Right: a stream under the TOC into a lake where 伯牙 plays the qin; seals
  「高山」 top-left and 「流水」 bottom-right with their verses.
- Everything stops for `prefers-reduced-motion` and is absent in E-Ink.

## E-Ink

`?eink=1` or an E-Ink user agent (`?web=1` exits): pure black on white, no
motion, no colour, no fixed chrome. Articles and entry lists are paged into
viewport columns with `← prev · 01 / 31 · next →`; the TOC becomes a contents
page and its links turn to the right page. Content inside the paged box must
not be a scroll container, or paging falls back to scrolling.

## Don't

- Cards, shadows, gradients, rounded boxes, or a second accent colour.
- Spot colour as text on the light ground (use `--spot-ink`).
- Motion that shifts layout or carries meaning.
- Anything that differs in header geometry from page to page.

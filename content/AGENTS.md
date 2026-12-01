# Content

Markdown only; presentation lives in `layouts/`.

## Sections

- `posts/` blog articles; `posts/_index.md` owns `/blog/`. Never add a
  `content/blog/` section.
- `clippings/` saved external articles; `code-space/` tool guides.
- Root pages (`about.md`, `archive.md`, `ink-reader.md`) pick a `pageKind`.

## Front matter

- Posts: title, date, stable slug, categories, tags, short description.
- Clippings: `published` and `created` (list prefers `published`, shows
  `YYYY-MM-DD`); keep source attribution.
- Series: `series` (lowercase slug, e.g. `adk`) + unique numeric
  `series_order`. The blog list places a series at its newest member's date
  and groups members by order. Collection pages and draft templates are not
  members.
- Unfinished work: `draft: true`; no template placeholders in published pages.

## ADK source-reading series

- Baseline ADK-Go `v2.4.0` (commit `4e57df40cbd35f055ba654b03ffb0e509fdd754a`);
  link source as `blob/v2.4.0/`.
- `posts/adk.md` (`/blog/adk/`) is the collection and source of truth for
  reading order; members use `series: adk`. Only mark an article verified
  after checking it against the baseline.
- Start from `posts/adk-source-reading-template.md` (stays draft, unlinked).
- Outline: source map; interfaces/data; execution/data/event flow; details;
  architecture/boundaries; purpose/trade-offs; takeaways; references. Keep
  useful source comments; label excerpts vs pseudocode.

## Conventions

- Keep slugs; add `aliases` for old URLs.
- Local images use root-relative `/assets/...`.
- Annotations: `{{</* ann n amber "label" */>}}target{{</* /ann */>}}`;
  directions n ne e se s sw w nw; colours amber blue green red purple rainbow.
- No Obsidian embeds or Jekyll Liquid.

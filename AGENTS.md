# Repository Guide

Hugo site for jiabin.dev (also served at elonnzhang.github.io). GitHub Actions
builds it and deploys `public/` to GitHub Pages. Visual design: DESIGN.md.

## Architecture: archie base + patch

- `themes/archie/` is the vendored base (`theme: archie`). Don't edit it;
  override from the project.
- `layouts/` holds only overrides:
  - `_default/baseof.html` shell; menu pages get no `cd ..`.
  - `partials/head.html` masthead (prompt + space dropdown from
    `data/site.yaml`, lowercase nav, `light/dark` text toggle) and the
    script tags; `partials/footer.html` one-line colophon with ink/web links.
  - `_default/single|list|term|terms|archive.html`; `index.html` is the home
    cover with the NoLE cube from `assets/illustrations/nole.txt`.
  - `_markup/`: mermaid figure, images (CDN via `partials/remote-asset.html`
    when `params.remoteAssets.enabled`, lazy), table wrapper.
  - `gallery/` + `partials/gallery-*`: gallery in the main shell. Photos go in
    front matter `photos:`, not `images:` (Hugo's OpenGraph reads that).
    `gallery.js` does justified rows (>720px) and the lightbox.
  - shortcodes: `ann` (neat-annotations), `series-list`, `instagram`.
- CSS, all via `params.customCSS` in this order: `chroma.css`,
  `neat-annotations.css` (vendored, MIT), `tui-patch.css` (the whole visual
  system).
- `static/assets/js/`: `eink-init.js` (`params.customJS`); `eink-reader.js`,
  `ascii-fx.js`, `space-switcher.js` (head.html); `nole-flow.js` (home);
  `reading-progress.js`, `shanshui.js`, `mermaid*.js` (single.html).
  Scripts that change often get an md5 `?v=` query in their tag.
- The old full TUI theme is in git history (commit 2921f74). Port pieces as
  patches; never restore it into `layouts/` wholesale.

## Directories

`content/` Markdown · `assets/` Hugo Pipes · `static/` copied as is ·
`data/` template data · `hugo.yaml` config · `go-change-lab/` Vite app built
into `static/go-change-lab/` · `cloudflare/` optional E-Ink Worker ·
`public/` generated, never edit or commit. Jekyll files are leftovers.

## Commands

    hugo --gc --minify --destination /tmp/elonnzhang-hugo-check   # check build
    cd go-change-lab && npm ci && npm run build && cp -R dist/. ../static/go-change-lab/

## Rules

- Preserve public URLs (e.g. `/raft`, `/gogc`); jiabin.dev stays canonical.
- Nav comes from `menu.main`: home, blog, clippings, archive, about, tags.
- Prompt `elonnzhang@<space>$`: one continuous underline (`.tui-prompt`).
- E-Ink: `?eink=1` or an E-Ink UA turns it on, `?web=1` turns it off; styles
  at the end of `tui-patch.css`. Keep content inside the paged box
  `overflow: visible`. `/ink-reader` is not ported (its partial is in 2921f74).
- Root-relative or Hugo-generated URLs for local assets; no secrets or local
  paths.

## Verify

1. Production build passes; fingerprinted CSS present in the built `<head>`.
2. Check the changed page and one article, light and dark, at >=1360px and
   narrow; for header/nav changes, every menu page (header must not move).
3. Mermaid: renders, fits, fullscreen opens/closes. E-Ink: `?eink=1` pages.
4. `git diff --check`.

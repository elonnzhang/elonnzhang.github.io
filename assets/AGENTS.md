# Assets

- Live CSS: `css/chroma.css`, `css/neat-annotations.css`, `css/tui-patch.css`
  (loaded via `params.customCSS`).
- `illustrations/nole.txt` is the home ASCII cube.
- Use the tokens in DESIGN.md; letter-spacing 0; every new rule needs a dark
  (`html[data-theme="dark"]`) and E-Ink (`html.eink`) check.
- Fonts, images and browser scripts go in `static/` unless Hugo must process
  them. No external font services or new build dependencies.

# Cloudflare

- DNS for jiabin.dev.
- Optional R2 bucket `blog-img` mirrors assets at `blog-assets.jiabin.dev`;
  `static/assets/` stays the source of truth. Sync only with the non-pruning
  `scripts/sync-remote-assets.sh`.
- Optional Worker: redirect GET/HEAD carrying `X-Eink: 1`, `Eink: 1` or
  `Prefer: eink` to the same URL with `eink=1`; keep other query parameters,
  never touch POST. No rendering or content logic in the Worker.
- Document DNS and route changes in `docs/`.

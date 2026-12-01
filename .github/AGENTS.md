# GitHub Automation

`workflows/hugo.yml` is the production deploy: checkout, pinned Hugo extended,
build go-change-lab (`npm ci`) into `static/go-change-lab/`, `hugo --gc
--minify`, upload `public/`, deploy with the Pages actions.

Least-privilege permissions, no secrets in source. Verify changes with an
equivalent local build.

# PR #<number> — Update Render API rewrite and R2 image CSP in render.yaml

**Branch:** `fix/render-api-and-r2-csp` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
- Update `eneba-web` `/api/*` rewrite destination in `render.yaml` from `https://eneba-api.onrender.com/api/*` to the deployed Render API URL (`https://eneba-api-u7y4.onrender.com/api/*`).
- Add the Cloudflare R2 public bucket origin (`https://pub-171d376f3ed341e7a6b2fcd2aae836c3.r2.dev`) to `eneba-web` `Content-Security-Policy` `img-src` in `render.yaml`.

## Why
Render assigned the `eneba-api-u7y4` subdomain and product cover images are served from the R2 public URL, so both must be reflected in `render.yaml` to keep Blueprint syncs accurate and prevent browser CSP blocks on cover images.

## Choices
| Question | Decision |
|:--|:--|
| Keep rewrite & R2 CSP synced in `render.yaml`? | Yes (user edited `render.yaml` directly and asked to commit and push) |

## Steps
- [x] Create branch `fix/render-api-and-r2-csp` with user's `render.yaml` updates
- [ ] Run CodeScene safeguard, security review, and spec compliance check
- [ ] Push branch, open PR, add `changelogs/pr-<number>.html` + `pr-plans/pr-<number>.md`, watch CI, and merge

## Approval
- 2026-12-13: user edited `render.yaml` directly and instructed "commit and push".

# Folio PDF tools

A browser-based PDF workspace for merging PDFs, extracting selected pages, and
rotating pages. PDF processing runs in the browser; this static site does not
upload selected files to a server.

## Run locally

```sh
npm ci
npm run dev
```

## Deploy to GitHub Pages

The GitHub Actions workflow in `.github/workflows/deploy.yml` builds the Vite
site and deploys it to GitHub Pages when changes are pushed to `main`. Vite
automatically uses the repository subpath for project sites and the root path
for `{owner}.github.io` user or organization sites.

1. Push this project to a GitHub repository on the `main` branch.
2. In the repository, open **Settings → Pages** and set **Build and deployment
   → Source** to **GitHub Actions**.
3. Open the **Actions** tab and wait for **Deploy to GitHub Pages** to finish.
   The workflow displays the published URL.

The workflow builds only the `dist` output. Do not commit `node_modules`; keep
the lockfile so GitHub Actions can install reproducibly with `npm ci`.

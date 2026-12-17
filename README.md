# Folio PDF tools

A browser-based PDF workspace for viewing PDFs, merging files, extracting or
removing pages, rotating and cropping pages, adding page numbers, placing text,
and adding PNG/JPEG images. PDF processing runs in the browser; this static
site does not upload selected files to a server.

Text is added as a new overlay rather than editing text already embedded in
the PDF. Cropping affects the selected page; image placement is done by clicking
the preview, and page numbering adds centered numbers to every page.

## Run locally

```sh
npm ci
npm run dev
```

Run the PDF operation tests with:

```sh
npm test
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

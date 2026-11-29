# Life OS

Local-first personal productivity, study focus, nutrition macro & consistency companion PWA built with React, TypeScript, Tailwind CSS, and IndexedDB (Dexie).

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Static Production Build (GitHub Pages)

```bash
npm run build
```

This generates the static bundle into `dist/` using relative `./` asset paths so it works cleanly at `https://<username>.github.io/<repo>/` as well as custom domains.

## Deploy to GitHub Pages

1. Push this repository (including `package.json`, `package-lock.json`, and `.github/workflows/deploy.yml`) to the `main` branch on GitHub.
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.

Every push to `main` automatically runs `npm ci`, `npm run build`, adds a `404.html` SPA fallback, and publishes `./dist` to GitHub Pages.

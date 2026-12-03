/**
 * @module core/paths
 * Resolves static public asset paths cleanly across root hosting,
 * GitHub Pages subpaths (`./`), and Capacitor Android WebView origins.
 */

export function assetUrl(path: string): string {
  const cleanPath = path.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || './';

  if (typeof document !== 'undefined' && (base === './' || base === '.')) {
    try {
      return new URL(cleanPath, document.baseURI).href;
    } catch {
      return `./${cleanPath}`;
    }
  }

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanPath}`;
}

export function resolveAssetUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  if (trimmed.startsWith(base)) {
    return trimmed;
  }

  const clean = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  return `${base}${clean}`;
}

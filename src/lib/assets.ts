import { getApiBaseUrl } from './apiClient';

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

  // Backend-hosted uploaded assets (/uploads/...) should resolve against VITE_API_BASE_URL when configured
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('uploads/')) {
    const normalizedUpload = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    const apiBase = getApiBaseUrl();
    if (apiBase) {
      return `${apiBase}${normalizedUpload}`;
    }
    return normalizedUpload;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  if (trimmed.startsWith(base)) {
    return trimmed;
  }

  const clean = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  return `${base}${clean}`;
}

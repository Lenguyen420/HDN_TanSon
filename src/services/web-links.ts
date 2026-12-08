import { apiBaseUrl } from "./api";

export const externalWebLinksEnabled = !import.meta.env.PROD || import.meta.env.VITE_ENABLE_EXTERNAL_WEB_LINKS === "true";

export function externalWebLink(value?: string | null) {
  if (!externalWebLinksEnabled || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function canOpenHostedFile(url: URL) {
  if (externalWebLinksEnabled) return true;
  return url.origin === new URL(apiBaseUrl, window.location.origin).origin;
}

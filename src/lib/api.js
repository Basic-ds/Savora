const DEFAULT_BASE = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')

export function apiUrl(path, base = DEFAULT_BASE) {
  const cleanBase = String(base || '').trim().replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return cleanBase ? `${cleanBase}${cleanPath}` : cleanPath
}

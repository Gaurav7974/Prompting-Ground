// Retry-After may be seconds or an HTTP date.
export function retrySeconds(header: string | null) {
  if (!header?.trim()) return 10;
  const seconds = /^\d+(\.\d+)?$/.test(header)
    ? Number(header)
    : (Date.parse(header) - Date.now()) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(86400, Math.ceil(seconds)) : 10;
}

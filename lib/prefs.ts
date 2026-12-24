export const prefsKey = "prompting-ground:prefs:v1";

export function parseCompress(raw: string | null) {
  if (!raw || raw.length > 1024) return true;
  try {
    const prefs = JSON.parse(raw);
    if (prefs && Object.hasOwn(prefs, "compress") && typeof prefs.compress === "boolean") {
      return prefs.compress;
    }
  } catch {}
  return true;
}

export function readCompress() {
  try {
    return parseCompress(localStorage.getItem(prefsKey));
  } catch {
    return true;
  }
}

export function saveCompress(compress: boolean) {
  try {
    localStorage.setItem(prefsKey, JSON.stringify({ compress }));
  } catch {}
}

type Clash = { a: string; b: string; tension: string; reconcile: string };

export function findClash(entries: Clash[], a: string, b: string) {
  return entries.find(row => (row.a === a && row.b === b) || (row.a === b && row.b === a));
}

/** Semver-ish comparison used for the `/config` force-update gate. */
export function isVersionBehind(current: string, min: string): boolean {
  const a = current.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const b = min.split('.').map((part) => Number.parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const left = a[index] ?? 0;
    const right = b[index] ?? 0;
    if (left < right) return true;
    if (left > right) return false;
  }
  return false;
}

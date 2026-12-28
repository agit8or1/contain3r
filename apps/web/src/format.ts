/** Small helpers shared by the editor and the on-demand panels (no canvas, 3D or PDF code). */
export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "18,500" or "18500.50" → cents; empty → undefined; anything else → false */
export function parseDollars(v: string): number | undefined | false {
  const t = v.replace(/[$,\s]/g, '');
  if (!t) return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return false;
  return Math.round(Number(t) * 100);
}

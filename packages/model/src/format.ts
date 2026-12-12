/** Feet → feet-and-inches label, rounded to the nearest inch (carries 12" into feet). */
export function ftStr(ft: number): string {
  if (!Number.isFinite(ft)) return '—';
  const totalIn = Math.round(Math.abs(ft) * 12);
  const sign = ft < 0 && totalIn > 0 ? '-' : '';
  const whole = Math.floor(totalIn / 12);
  const inches = totalIn % 12;
  if (inches === 0) return `${sign}${whole}'`;
  if (whole === 0) return `${sign}${inches}"`;
  return `${sign}${whole}'-${inches}"`;
}

/** Integer cents → "$1,234" (whole dollars) or "$1,234.56" with cents. */
export function money(cents: number, withCents = false): string {
  const v = cents / 100;
  return (
    (v < 0 ? '-$' : '$') +
    Math.abs(v).toLocaleString('en-US', {
      minimumFractionDigits: withCents ? 2 : 0,
      maximumFractionDigits: withCents ? 2 : 0,
    })
  );
}

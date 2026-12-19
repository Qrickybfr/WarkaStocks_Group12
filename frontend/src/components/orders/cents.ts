export function toCents(amount: string): number {
  const trimmed = amount.trim();
  if (!trimmed) return 0;

  const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(trimmed);
  if (!match) return 0;

  const sign = match[1] === "-" ? -1 : 1;
  const intPart = Number.parseInt(match[2] ?? "0", 10);
  const fracRaw = (match[3] ?? match[4] ?? "").padEnd(2, "0").slice(0, 2);
  const fracPart = Number.parseInt(fracRaw, 10);

  return sign * (intPart * 100 + fracPart);
}

export function fromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");

  return `${sign}${whole}.${frac}`;
}

export function lineTotal(unitPrice: string, quantity: number): string {
  const safeQty = Number.isFinite(quantity)
    ? Math.max(0, Math.trunc(quantity))
    : 0;
  return fromCents(toCents(unitPrice) * safeQty);
}

export function sum(amounts: string[]): string {
  const totalCents = amounts.reduce(
    (acc, amount) => acc + toCents(amount),
    0,
  );
  return fromCents(totalCents);
}


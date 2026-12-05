const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => {
    const idx = Number(digit);
    return PERSIAN_DIGITS[idx] ?? digit;
  });
}

export function formatNumber(
  value: number,
  options?: { usePersianDigits?: boolean; maxFractionDigits?: number },
): string {
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: options?.maxFractionDigits ?? 1,
  }).format(value);
  return options?.usePersianDigits ? toPersianDigits(formatted) : formatted;
}

export function formatPercent(
  value: number,
  options?: { usePersianDigits?: boolean },
): string {
  const clamped = Math.round(value);
  const text = `${clamped}%`;
  return options?.usePersianDigits ? toPersianDigits(text) : text;
}

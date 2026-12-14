export function formatFixed(value: number | undefined, decimals = 1, fallback = '—'): string {
  if (value === undefined || Number.isNaN(value)) {
    return fallback;
  }
  return value.toFixed(decimals);
}

export function formatPercent(ratio: number | undefined, decimals = 0): string {
  if (ratio === undefined || Number.isNaN(ratio)) {
    return '—';
  }
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatTons(tons: number | undefined): string {
  if (tons === undefined || Number.isNaN(tons)) {
    return '—';
  }
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }).format(tons);
}

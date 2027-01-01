/** Deterministic, host-independent formatters shared across workbench views. */
/** Formats non-negative byte counts using binary units. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / (1024 ** 2)).toFixed(2)} MB`;
  return `${(bytes / (1024 ** 3)).toFixed(2)} GB`;
}

function finite(value: number): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function trimTrailingZero(text: string): string {
  return text.endsWith(".0") ? text.slice(0, -2) : text;
}

/** Formats counts concisely: `0`, `950`, `1.2K`, `3.4M`, `1.1B`. */
export function formatCompactNumber(value: number): string {
  const num = finite(value);
  if (num === null) return "0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs < 1_000) return `${sign}${Math.round(abs)}`;
  if (abs < 1_000_000) {
    const scaled = abs / 1_000;
    const text = scaled >= 100 ? Math.round(scaled).toString() : trimTrailingZero(scaled.toFixed(1));
    return `${sign}${text}K`;
  }
  if (abs < 1_000_000_000) {
    const scaled = abs / 1_000_000;
    const text = scaled >= 100 ? Math.round(scaled).toString() : trimTrailingZero(scaled.toFixed(1));
    return `${sign}${text}M`;
  }
  const scaled = abs / 1_000_000_000;
  const text = scaled >= 100 ? Math.round(scaled).toString() : trimTrailingZero(scaled.toFixed(1));
  return `${sign}${text}B`;
}

/** Formats token counts using compact engineering suffixes. */
export function formatTokens(tokens: number): string {
  return formatCompactNumber(tokens);
}

/** Formats durations in milliseconds into compact readable units. */
export function formatDuration(ms: number): string {
  const num = finite(ms);
  if (num === null || num <= 0) return "0ms";
  const rounded = Math.round(num);
  if (rounded < 1_000) return `${rounded}ms`;
  const totalSeconds = Math.floor(rounded / 1_000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (totalMinutes < 60) return seconds > 0 ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 24) return `${totalHours}h ${String(minutes).padStart(2, "0")}m`;
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

/** Formats monetary estimates with deterministic symbol and precision rules. */
export function formatCurrency(amount: number, currency: "USD" | "CNY" | string = "USD"): string {
  const num = finite(amount) ?? 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const symbol = currency === "USD" ? "$" : currency === "CNY" ? "¥" : `${currency} `;
  let formatted: string;
  if (abs === 0) formatted = "0.00";
  else if (abs < 0.01) formatted = abs.toFixed(4);
  else if (abs < 1_000) formatted = abs.toFixed(2);
  else formatted = formatCompactNumber(abs);
  return `${sign}${symbol}${formatted}`;
}

export interface FormatPercentOptions {
  /** Treat `value` as a `0..1` ratio instead of `0..100`. */
  fromRatio?: boolean;
  /** Number of decimal digits (default: 0). */
  digits?: number;
}

/** Formats percentages clamped to finite display strings. */
export function formatPercent(value: number, options?: FormatPercentOptions): string {
  const num = finite(value);
  if (num === null) return "0%";
  const scaled = options?.fromRatio ? num * 100 : num;
  const digits = Math.max(0, Math.min(3, Math.floor(options?.digits ?? 0)));
  return `${scaled.toFixed(digits)}%`;
}

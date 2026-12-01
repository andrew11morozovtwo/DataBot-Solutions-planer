const pad = (value: number) => String(value).padStart(2, '0');

/** Не использовать toISOString().slice(0, 10): это дата UTC, а не местная. */
export function localISODate(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localISOTime(date = new Date()): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** ISO 8601 с местным смещением; момент времени однозначен. */
export function localISOTimestamp(date = new Date()): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return `${localISODate(date)}T${localISOTime(date)}:${pad(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}

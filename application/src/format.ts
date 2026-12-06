/** Shared date and ILS presentation formatting. */
export type DateRange = { start: string; end: string };
export const money = (agorot: number) => `₪${(agorot / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function displayDate(iso: string, long = false) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)));
}
export function dateRangeLabel(range: DateRange) {
  return range.start === range.end ? displayDate(range.start) : `${displayDate(range.start)} – ${displayDate(range.end)}`;
}

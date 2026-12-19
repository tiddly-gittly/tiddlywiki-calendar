import type { ITiddlyWiki } from 'tiddlywiki';
import { utcRange } from './utcRange';

export function execute({ start, end }: { start: string; end: string }, { $tw }: { $tw: ITiddlyWiki }) {
  const { wiki, utils } = $tw;
  const [from, until] = utcRange(start, end, utils);
  if (until <= from || Date.parse(end) - Date.parse(start) > 32 * 86400000) throw new Error('Expected 0 < duration <= 32 days');

  const events = [];
  const valid = (value: unknown): value is string => typeof value === 'string' && /^\d{17}$/.test(value) && utils.stringifyDate(utils.parseDate(value)!) === value;
  const coverage = 'Busy intervals clipped to the requested UTC window. No recurrence expansion or custom sources; availability is unverified.';
  const candidates = wiki.filterTiddlers('[all[tiddlers]!is[system]!is[draft]field:calendarEntry[yes]!has[rrule]sort[startDate]]');
  for (const title of candidates) {
    const { startDate, endDate, status, caption } = wiki.getTiddler(title)!.fields;
    if (!valid(startDate) || !valid(endDate) || endDate <= startDate || endDate <= from || startDate >= until) continue;
    if (events.length === 20) return { events, truncated: true, coverage };
    events.push({
      label: (typeof caption === 'string' && caption ? caption : title).slice(0, 100),
      start: utils.parseDate(startDate < from ? from : startDate)!.toISOString(),
      end: utils.parseDate(endDate > until ? until : endDate)!.toISOString(),
      ...(startDate < from && { startsEarlier: true }),
      ...(endDate > until && { endsLater: true }),
      tentative: status === 'tentative',
    });
  }
  return { events, truncated: false, coverage };
}

import type { ITiddlyWiki } from 'tiddlywiki';
import { utcRange } from './utcRange';

export function execute({ label, start, end }: { label: string; start: string; end: string }, { $tw }: { $tw: ITiddlyWiki }) {
  const { wiki, utils } = $tw;
  // Captions may be wikified by the calendar or title-caption plugin.
  if (typeof label !== 'string' || !label.trim() || label.length > 100 || !/^[\p{L}\p{M}\p{N} .,:()，。：（）+&-]+$/u.test(label)) {
    throw new Error('Use a short plain event label without markup');
  }
  const [startDate, endDate] = utcRange(start, end, utils);
  if (endDate <= startDate || Date.parse(end) - Date.parse(start) >= 86400000) throw new Error('Expected 0 < duration < 24 hours');
  const caption = label.trim();
  const candidates = wiki.filterTiddlers('[all[tiddlers]!is[system]!is[draft]field:calendarEntry[yes]]');
  for (const title of candidates) {
    const fields = wiki.getTiddler(title)!.fields;
    if (fields.startDate === startDate && fields.endDate === endDate && (fields.caption || title) === caption) {
      return { created: false, reason: 'Matching event already exists' };
    }
  }
  const title = wiki.generateNewTitle('Calendar hold ' + startDate, {});
  wiki.addTiddler(
    new $tw.Tiddler(wiki.getCreationFields(), wiki.getModificationFields(), {
      title,
      caption,
      calendarEntry: 'yes',
      _is_titleless: 'yes',
      startDate,
      endDate,
      status: 'tentative',
      text: '',
    }),
  );
  const saved = wiki.getTiddler(title)?.fields;
  if (saved?.status !== 'tentative' || saved.startDate !== startDate || saved.endDate !== endDate || saved.caption !== caption) {
    throw new Error('Could not verify hold; inspect calendar before retrying');
  }
  return { created: true, title, status: saved.status, start, end };
}

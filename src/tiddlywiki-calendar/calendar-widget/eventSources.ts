import type { EventInput, EventSourceFuncArg } from '@fullcalendar/core';
import type { IContext } from './initCalendar';

export const disabledSources = '$:/plugins/linonetwo/tw-calendar/settings/disabledEventSources';

export function getEventSourceTitles(context: IContext): string[] {
  if (context.eventSources !== undefined) return $tw.wiki.filterTiddlers(context.eventSources, context.widget);
  const disabled = $tw.wiki.getTiddlerList(disabledSources);
  return $tw.wiki.getTiddlersWithTag('$:/tags/Calendar/EventSource').filter(title => !disabled.includes(title));
}

/** A malformed provider record must not hide ordinary appointments or other providers. */
function parseRecord(record: string): EventInput[] {
  const event = $tw.utils.parseJSONSafe<EventInput | undefined>(record);
  if (!event || typeof event !== 'object') return [];
  if (event.extendedProps?.activityLog && !event.allDay && typeof event.start === 'string') {
    // FullCalendar defaults missing or equal ends to one hour. Give the point its minimum
    // layout height and collision handling without changing the underlying check-in.
    const time = Date.parse(event.start);
    if (!Number.isFinite(time)) return [];
    return [{ ...event, display: 'list-item', end: new Date(time + 1).toISOString() }];
  }
  return [event];
}

/** Registered filters run with their own currentTiddler and the visible half-open range. */
export function getSourceEvents(context: IContext, range: EventSourceFuncArg): EventInput[] {
  const sources = getEventSourceTitles(context);
  if (!sources.length && !context.eventFilter) return [];
  const widget = (context.widget ?? $tw.rootWidget).makeFakeWidgetWithVariables({
    calendarStart: $tw.utils.stringifyDate(range.start),
    calendarEnd: $tw.utils.stringifyDate(range.end),
  });
  const records = sources.flatMap((title) => {
    const filter = $tw.wiki.getTiddler(title)?.getFieldString('filter');
    if (!filter) return [];
    return $tw.wiki.filterTiddlers(filter, widget.makeFakeWidgetWithVariables({ currentTiddler: title }));
  });
  if (context.eventFilter) records.push(...$tw.wiki.filterTiddlers(context.eventFilter, widget));
  return records.flatMap(parseRecord);
}

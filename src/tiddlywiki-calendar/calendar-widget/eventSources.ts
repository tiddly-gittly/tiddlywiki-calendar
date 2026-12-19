import type { EventInput, EventSourceFuncArg } from '@fullcalendar/core';
import type { IContext } from './initCalendar';

export const disabledSources = '$:/plugins/linonetwo/tw-calendar/settings/disabledEventSources';

function runFilter(filter: string, widget: IContext['widget']): string[] {
  try {
    return $tw.wiki.filterTiddlers(filter, widget);
  } catch (error) {
    console.warn('Calendar event source failed', error);
    return [];
  }
}

export function getEventSourceTitles(context: IContext): string[] {
  if (context.eventSources !== undefined) return runFilter(context.eventSources, context.widget);
  const disabled = $tw.wiki.getTiddlerList(disabledSources);
  return $tw.wiki.getTiddlersWithTag('$:/tags/Calendar/EventSource').filter(title => !disabled.includes(title));
}

/** A malformed provider record must not hide ordinary appointments or other providers. */
function parseRecord(record: string): EventInput[] {
  const input = $tw.utils.parseJSONSafe<EventInput | undefined>(record);
  if (!input || typeof input.title !== 'string' || typeof input.start !== 'string' || !Number.isFinite(Date.parse(input.start))) return [];
  // A projection is not a writable wiki tiddler, even if its label matches a real title.
  const event: EventInput = {
    id: input.id,
    title: input.title,
    start: input.start,
    end: typeof input.end === 'string' ? input.end : undefined,
    allDay: input.allDay,
    display: input.display,
    color: input.color,
    backgroundColor: input.backgroundColor,
    borderColor: input.borderColor,
    textColor: input.textColor,
    editable: false,
    extendedProps: { ...input.extendedProps, calendarSource: true },
  };
  if (event.extendedProps?.activityLog && !event.allDay && typeof event.start === 'string') {
    // FullCalendar defaults missing or equal ends to one hour. Give the point its minimum
    // layout height and collision handling without changing the underlying check-in.
    const time = Date.parse(event.start);
    if (!Number.isFinite(time) || !Number.isFinite(new Date(time + 1).getTime())) return [];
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
    return runFilter(filter, widget.makeFakeWidgetWithVariables({ currentTiddler: title }));
  });
  return (context.eventFilter ? records.concat(runFilter(context.eventFilter, widget)) : records).flatMap(parseRecord);
}

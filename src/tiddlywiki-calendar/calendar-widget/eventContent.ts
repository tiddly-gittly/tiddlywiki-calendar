import type { CustomContentGenerator, EventContentArg } from '@fullcalendar/core';
import type { h, VNode } from '@fullcalendar/core/preact';
import { allowedTiddlerTypeToPreview, draftTiddlerCaptionTitle, draftTiddlerTitle, DURATION_THRESHOLD_FOR_SHOWING_TIME_AT_BOTTOM } from './constants';
import type { IContext } from './initCalendar';
import { lingo } from './lingo';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dateDurationMacro = require('$:/plugins/linonetwo/tw-calendar/date-duration-macro') as {
  run: (startDateString: string, endDateString: string) => string;
};
const getDateDuration = dateDurationMacro.run;

export function isEventObscured(context: IContext, title: string): boolean {
  return context.obscureFilter !== undefined &&
    $tw.wiki.filterTiddlers(context.obscureFilter, context.parentWidget, $tw.wiki.makeTiddlerIterator([title])).length > 0;
}

/**
 * Get content of event in 'timeGridThreeDay' and 'timeGridWeek'
 * See `$:/plugins/linonetwo/tw-calendar/calendar-widget/widget.css` for style about container (.fc-event-main-tags).
 */
export function getEventContent(context: IContext): CustomContentGenerator<EventContentArg> {
  return (argument, createElement: typeof h) => {
    const timeElement = createElement('div', {}, argument.timeText);
    const isObscured = isEventObscured(context, argument.event.title);
    const occupied = (duration?: VNode) => createElement('div', { className: 'fc-event-title-occupied' }, [lingo('Occupied'), timeElement, duration]);
    if (argument.event.extendedProps.activityLog) {
      if (isObscured) return occupied();
      const { activityLabel = argument.event.title, activityCount } = argument.event.extendedProps;
      const count = activityCount > 1 ? ` ×${activityCount}` : '';
      if (!argument.event.allDay && argument.view.type.startsWith('timeGrid')) {
        const label = `${argument.timeText} ${String(activityLabel)}${count}`;
        return createElement('div', { className: 'fc-event-main-frame' }, [
          createElement('span', { className: 'fc-daygrid-event-dot', 'aria-hidden': true }),
          createElement('span', { className: 'fc-event-title', title: label }, label),
        ]);
      }
      return createElement('div', {}, [argument.timeText, ' ', String(activityLabel), count]);
    }
    // if this tiddler is calendar draft, use draft caption instead
    const isSource = argument.event.extendedProps.calendarSource === true;
    const titleText = !isSource && argument.event.title === draftTiddlerTitle
      ? ($tw.wiki.getTiddler(draftTiddlerCaptionTitle)?.fields['draft.title'] ?? '...')
      : argument.event.title;
    const titleElement = createElement('div', {}, titleText);
    const tiddler = isSource ? undefined : $tw.wiki.getTiddler(argument.event.title);
    let duration = 0;
    /** this is for empty tiddler or tiddler not created (when user select range of time to create one), normally we will use captionElement below */
    if (tiddler === undefined) {
      if (isObscured) return occupied();
      let durationElement: VNode | undefined;
      if (argument.event.end instanceof Date && argument.event.start instanceof Date) {
        const startDate = $tw.utils.formatDateString(argument.event.start, '[UTC]YYYY0MM0DD0hh0mm0ss0XXX');
        const endDate = $tw.utils.formatDateString(argument.event.end, '[UTC]YYYY0MM0DD0hh0mm0ss0XXX');
        const durationText = getDateDuration(startDate, endDate);
        durationElement = createElement('div', {}, durationText);
        // @ts-expect-error The left-hand side of an arithmetic operation must be of type 'any', 'number', 'bigint' or an enum type.ts(2362)
        duration = argument.event.end - argument.event.start;
        if (duration >= DURATION_THRESHOLD_FOR_SHOWING_TIME_AT_BOTTOM) {
          return createElement('div', { style: 'height: 100%; display: flex; flex-direction: column; justify-content: space-between;' }, [
            createElement('div', {}, [titleElement, timeElement, durationElement]),
            createElement('div', {}, [timeElement, durationElement]),
          ]);
        }
      }
      return createElement('div', {}, [titleElement, timeElement, durationElement]);
    }

    /**
     * This might be empty due to lazy load.
     * But Lazy loading is very slow, make drag-create lagging on first open, so disable it here. Search `lazyLoad` in this repo to find where we do it.
     */
    const tiddlerText = tiddler.getFieldString('text', '');
    let captionResult: string | undefined | null;
    if (typeof tiddler.fields.caption === 'string' && context.widget !== undefined) {
      if (tiddler.fields.caption.includes('{{')) {
        const childTree = $tw.wiki.parseText('text/vnd.tiddlywiki', tiddler.fields.caption).tree;
        const astNode = { type: 'tiddler', children: childTree };
        const newWidgetNode = context.widget.makeChildWidget(astNode);
        // render tw content needs a temp real dom element, can't use vdom from `createElement`
        const temporaryEle = context.widget.document.createElement('div');

        newWidgetNode.render(temporaryEle, null);
        captionResult = temporaryEle.textContent;
      } else {
        // if caption not including transclusion (or maybe other wikitext syntax?) skip the expensive rendering
        captionResult = tiddler.fields.caption;
      }
    }

    const startDateString = tiddler.fields[context.startDateFields?.[0] ?? 'startDate'] as string | undefined;
    const endDateString = tiddler.fields[context.endDateFields?.[0] ?? 'endDate'] as string | undefined;
    let durationText = '';
    if (startDateString !== undefined && endDateString !== undefined) {
      durationText = getDateDuration(startDateString, endDateString);
      // @ts-expect-error The left-hand side of an arithmetic operation must be of type 'any', 'number', 'bigint' or an enum type.ts(2362)
      duration = $tw.utils.parseDate(endDateString) - $tw.utils.parseDate(startDateString);
    }
    const durationElement = durationText !== '' ? createElement('div', {}, durationText) : undefined;
    if (isObscured) return occupied(durationElement);
    const captionElement = typeof captionResult === 'string'
      ? createElement('div', { class: tiddlerText ? 'fc-event-title-with-text' : '' }, captionResult)
      : titleElement;
    // on small view like dayGridMonth that can only display an element
    if (['dayGridMonth'].includes(argument.view.type)) {
      return captionElement;
    }
    // on timeGridDay view, show full text, but ignore too long text that causes lagging
    const tiddlerType = tiddler.getFieldString('type', '');
    const textElement = allowedTiddlerTypeToPreview.includes(tiddlerType)
      ? createElement('div', {}, tiddlerText.substring(0, 2000))
      : createElement('div', {}, `(${lingo('EventContent/PreviewTooLarge')})`);
    const tagsElement = createElement('div', { class: 'fc-event-main-tags' }, tiddler.getFieldList('tags').map((tag) => createElement('span', {}, tag)));
    const contents = createElement('div', {}, [captionElement, tagsElement, timeElement, durationElement, textElement]);
    if (duration >= DURATION_THRESHOLD_FOR_SHOWING_TIME_AT_BOTTOM) {
      return createElement('div', { style: 'height: 100%; display: flex; flex-direction: column; justify-content: space-between;' }, [
        contents,
        createElement('div', {}, [timeElement, durationElement]),
      ]);
    }
    return contents;
  };
}

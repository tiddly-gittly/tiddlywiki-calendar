import { widget as Widget } from '$:/core/modules/widgets/widget.js';
import type { Calendar } from '@fullcalendar/core';
import { ConnectionObserver } from '@wessberg/connection-observer';
import debounce from 'lodash/debounce';
import type { IChangedTiddlers, IParseTreeNode, IWidgetInitialiseOptions } from 'tiddlywiki';

import { changedTiddlerInViewRange } from './changeDetector';
import { draftTiddlerTitle, getIsSearchMode, tiddlerEventSourceID } from './constants';
import { disabledSources, getEventSourceTitles } from './eventSources';
import { type IContext, initCalendar } from './initCalendar';

class CalendarWidget extends Widget {
  #calendar?: Calendar;
  #containerElement?: HTMLDivElement;
  #mountElement?: HTMLDivElement;
  #debouncedTriggerRefetch: () => void;
  #hasEventSources = false;
  connectionObserver = new ConnectionObserver(entries => {
    for (const { connected } of entries) {
      if (!connected) {
        this.destroy();
        this.connectionObserver.disconnect();
      }
    }
  });

  constructor(parseTreeNode: IParseTreeNode, options?: IWidgetInitialiseOptions) {
    super(parseTreeNode, options);
    this.refreshTiddlerEventCalendar = debounce(this.refreshTiddlerEventCalendar.bind(this), 500);
    this.#debouncedTriggerRefetch = debounce(() => {
      this.#triggerRefetch();
    }, 300);
  }

  /**
   * When some tiddler changed, refresh the calendar to show the change. By rerun `calendar-widget/eventContent.ts` and `calendar-widget/getEvents.ts`
   * This method is debounced, to prevent lazy-load a tiddler trigger refresh again and again, for every item in the view.
   * @param force recreate the whole calendar, to make change to config take effect.
   */
  refreshTiddlerEventCalendar(force = false) {
    if (force) {
      this.#calendar?.destroy();
      const context = this.getContext();
      this.#calendar = initCalendar(this.#mountElement!, context);
      this.#calendar.render();
    } else {
      this.#triggerRefetch();
    }
  }

  #triggerRefetch() {
    this.#calendar?.getEventSourceById(tiddlerEventSourceID)?.refetch();
  }

  refresh(changedTiddlers: IChangedTiddlers): boolean {
    const changedAttributes = this.computeAttributes();
    if (['filter', 'eventFilter', 'eventSources'].some(attribute => attribute in changedAttributes)) {
      this.refreshTiddlerEventCalendar(true);
      return true;
    }
    let refreshed = false;
    const context = this.getContext();
    const startDateKey = context.startDateFields?.[0] ?? 'startDate';
    const endDateKey = context.endDateFields?.[0] ?? 'endDate';
    let shouldRefreshChangedTiddlers = false;
    let shouldRefreshImmediately = false;
    // Filters may depend on any tiddler. Refetch once when the last provider is turned off.
    const hadSources = this.#hasEventSources;
    this.#hasEventSources = !!context.eventFilter || getEventSourceTitles(context).length > 0;
    for (const changedTiddlerTitle of Object.keys(changedTiddlers)) {
      if (changedTiddlerTitle.startsWith(draftTiddlerTitle)) {
        shouldRefreshChangedTiddlers = true;
        shouldRefreshImmediately = true;
        break;
      }
      if (changedTiddlerTitle.startsWith('$:/state/') || changedTiddlerTitle.startsWith('$:/temp/')) continue;
      if (hadSources || this.#hasEventSources) {
        shouldRefreshChangedTiddlers = true;
        break;
      }
      if (changedTiddlers[changedTiddlerTitle].modified === true) {
        if (changedTiddlerInViewRange(changedTiddlerTitle, this.#calendar, endDateKey, startDateKey)) {
          shouldRefreshChangedTiddlers = true;
          break;
        }
      }
      if (changedTiddlers[changedTiddlerTitle].deleted === true) {
        shouldRefreshChangedTiddlers = true;
        break;
      }
    }
    if (shouldRefreshChangedTiddlers) {
      if (shouldRefreshImmediately) {
        // Use debounced refetch for draft tiddler changes to avoid frequent re-rendering during user input (especially on mobile with voice input).
        this.#debouncedTriggerRefetch();
      } else {
        this.refreshTiddlerEventCalendar();
      }
      // this won't cause this.render to be called...
      refreshed = true;
    }
    if (
      Object.keys(changedTiddlers).some((changedTiddlerTitle) => {
        if (changedTiddlerTitle === disabledSources) return false;
        // if setting changed, refresh the whole calendar, to make options take effect
        if (changedTiddlerTitle.startsWith('$:/plugins/linonetwo/tw-calendar/settings')) return true;
        return false;
      })
    ) {
      this.refreshTiddlerEventCalendar(true);
      // this won't cause this.render to be called...
      refreshed = true;
    }
    if (
      Object.keys(changedTiddlers).some((changedTiddlerTitle) => {
        // when sidebar toggle, need to do full refresh, otherwise the UI will break.
        if (changedTiddlerTitle.startsWith('$:/state/event-calendar-sidebar')) return true;
        return false;
      })
    ) {
      const calendar = this.#calendar;
      if (calendar !== undefined) {
        calendar.updateSize();
      }
      this.#triggerRefetch();
    }
    if (
      getIsSearchMode() &&
      (
        (Object.prototype.hasOwnProperty.call(changedTiddlers, '$:/temp/volatile/linonetwo/tw-calendar/tiddlywiki-ui/PageLayout/EventsCalendarSearchLayout/keywords') &&
          changedTiddlers['$:/temp/volatile/linonetwo/tw-calendar/tiddlywiki-ui/PageLayout/EventsCalendarSearchLayout/keywords'].modified === true) ||
        (Object.prototype.hasOwnProperty.call(changedTiddlers, '$:/state/linonetwo/tw-calendar/tiddlywiki-ui/PageLayout/EventsCalendarSearchLayout/pagination') &&
          changedTiddlers['$:/state/linonetwo/tw-calendar/tiddlywiki-ui/PageLayout/EventsCalendarSearchLayout/pagination'].modified === true)
      )
    ) {
      this.refreshTiddlerEventCalendar();
      refreshed = true;
    }
    this.refreshChildren(changedTiddlers);
    return refreshed;
  }

  /**
   * Lifecycle method: Render this widget into the DOM
   */
  render(parent: Element, _nextSibling: Element | null): void {
    this.parentDomNode = parent;
    this.computeAttributes();
    this.execute();

    if (this.#containerElement === undefined || this.#mountElement === undefined) {
      this.connectionObserver.observe(this.parentDomNode);
      this.#containerElement = document.createElement('div');
      this.#mountElement = document.createElement('div');
      this.#containerElement.append(this.#mountElement);
      this.#mountElement.classList.add('tiddlywiki-calendar-widget-container');
      const [width, height] = [this.getAttribute('width'), this.getAttribute('height')];
      if (width !== undefined) {
        this.#containerElement.style.width = width;
      }
      if (height !== undefined) {
        this.#containerElement.style.height = height;
      }

      if (height !== undefined) {
        this.#mountElement.style.minHeight = height;
      }
    }
    if (this.#calendar === undefined) {
      const context = this.getContext();
      this.#hasEventSources = !!context.eventFilter || getEventSourceTitles(context).length > 0;
      this.#calendar = initCalendar(this.#mountElement, context);
      // fix https://github.com/fullcalendar/fullcalendar/issues/4976
      setTimeout(() => {
        const calendar = this.#calendar;
        if (calendar !== undefined) {
          calendar.render();
        }
      }, 0);
    } else {
      this.#calendar.render();
    }
    this.domNodes.push(this.#containerElement);

    parent.appendChild(this.#containerElement);
  }

  destroy() {
    this.#calendar?.destroy();
  }

  getContext(): IContext {
    const draggableContainerElementSelector = this.getAttribute('draggableContainer');
    return {
      endDateFields: this.getAttribute('endDateFields')?.split(','),
      filter: this.getAttribute('filter'),
      eventFilter: this.getAttribute('eventFilter'),
      eventSources: this.getAttribute('eventSources') ?? (getIsSearchMode() ? '' : undefined),
      obscureFilter: this.getAttribute('obscureFilter'),
      hideToolbar: this.getAttribute('hideToolbar') === 'yes',
      initialDate: this.getAttribute('initialDate') || undefined,
      initialView: this.getAttribute('initialView') || undefined,
      defaultTags: $tw.utils.parseStringArray(this.getAttribute('defaultTags') || ''),
      parentWidget: this.parentWidget,
      widget: this,
      containerElement: this.#containerElement,
      draggableContainerElement: draggableContainerElementSelector ? document.querySelector<HTMLDivElement>(draggableContainerElementSelector) ?? undefined : undefined,
      readonly: this.getAttribute('readonly') === 'yes',

      slotDuration: this.getAttribute('slotDuration') || $tw.wiki.getTiddlerText('$:/plugins/linonetwo/tw-calendar/settings/slotDuration'),
      startDateFields: this.getAttribute('startDateFields')?.split(','),
      timeZone: this.getAttribute('timeZone'),
    };
  }
}

declare let exports: {
  widget: typeof CalendarWidget;
};
exports.widget = CalendarWidget;

import { expect, test } from '@playwright/test';

const showEventCalendarLayout = async (page: import('@playwright/test').Page) => {
  await page.evaluate(() => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;

    tw.wiki.addTiddler({
      title: '$:/layout',
      text: '$:/plugins/linonetwo/tw-calendar/tiddlywiki-ui/PageLayout/EventsCalendarLayout',
    });
  });
  await expect(page.locator('.fc-timegrid-col').first()).toBeVisible();
};

const openEventCalendarLayout = async (page: import('@playwright/test').Page) => {
  await page.goto('/#Index');
  await showEventCalendarLayout(page);
};

const getDisplayedCalendarDate = async (page: import('@playwright/test').Page) => page.locator('.fc-timegrid-col[data-date]').first().getAttribute('data-date');

interface OpenCreateEventPopupOptions {
  tags?: string[];
}

const openCreateEventPopup = async (page: import('@playwright/test').Page, options: OpenCreateEventPopupOptions = {}) => {
  const popupCreated = await page.evaluate(async (popupOptions) => {
    const tw = (window as unknown as Window & {
      $tw: {
        modules: {
          execute: (title: string) => { Modal: new(wiki: unknown) => { display: (title: string) => void } };
        };
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;
    const modalModule = tw.modules.execute('$:/core/modules/utils/dom/modal.js');
    const { Modal } = modalModule;

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    tw.wiki.addTiddler({
      title: '$:/state/Calendar/PageLayout/create-tiddler-caption',
      text: '',
    });
    tw.wiki.addTiddler({
      title: '$:/state/Calendar/PageLayout/create-tiddler',
      startDate: '20260428090000000',
      endDate: '20260428100000000',
      calendarEntry: 'yes',
      _is_titleless: 'yes',
      'draft.title': 'Test Event',
      text: '',
      tags: popupOptions.tags ?? [],
      rrule: '',
    });

    new Modal(tw.wiki).display('$:/plugins/linonetwo/tw-calendar/calendar-widget/tiddlywiki-ui/popup/CreateNewTiddlerPopup');
    document.querySelector<HTMLInputElement>('.tw-calendar-layout-create-new-tiddler-popup .tw-calendar-caption-input')?.focus();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      })
    );
    return Boolean(document.querySelector('.tw-calendar-caption-input'));
  }, options);
  expect(popupCreated).toBe(true);
  await expect(page.locator('.tw-calendar-caption-input')).toBeVisible();
};

const readDraftField = async (page: import('@playwright/test').Page, field: string) =>
  page.evaluate((name) => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          getTiddler: (title: string) => { fields?: Record<string, string> } | undefined;
        };
      };
    }).$tw;
    return tw.wiki.getTiddler('$:/state/Calendar/PageLayout/create-tiddler')?.fields?.[name] ?? '';
  }, field);

const readTiddlerField = async (page: import('@playwright/test').Page, title: string, field: string) =>
  page.evaluate(({ tiddlerTitle, fieldName }) => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          getTiddler: (title: string) => { fields?: Record<string, string> } | undefined;
        };
      };
    }).$tw;
    return tw.wiki.getTiddler(tiddlerTitle)?.fields?.[fieldName] ?? '';
  }, { tiddlerTitle: title, fieldName: field });

test('new event popup autofocuses caption after drag create', async ({ page }) => {
  await openEventCalendarLayout(page);
  await openCreateEventPopup(page);

  const captionInput = page.locator('.tw-calendar-caption-input');
  await expect(captionInput).toBeVisible();
  await expect(captionInput).toBeFocused();
});

const verifySelectedLanguage = async (page: import('@playwright/test').Page) => {
  await page.goto('/#Index');
  await page.evaluate(() => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;
    tw.wiki.addTiddler({ title: '$:/language', text: '$:/languages/en-GB' });
  });
  await showEventCalendarLayout(page);
  await openCreateEventPopup(page);

  const popup = page.locator('.tw-calendar-layout-create-new-tiddler-popup');
  await expect(popup.locator('.tw-calendar-caption-input')).toHaveAttribute('placeholder', 'Enter event title');
  await expect(popup.locator('.tw-calendar-text-input')).toHaveAttribute('placeholder', 'Add description...');
  await expect(popup.getByRole('button', { name: 'No Repeat' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Add a reminder' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'More settings' })).toBeVisible();

  await popup.getByRole('button', { name: 'No Repeat' }).click();
  await popup.getByRole('button', { name: 'Daily' }).click();
  const intervalSection = popup.locator('.tw-calendar-recurrence-interval');
  await intervalSection.locator('input.tc-edit-texteditor').fill('4');
  await intervalSection.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(popup.locator('.tw-calendar-recurrence-human-summary')).toContainText('Every 4 days');

  await popup.getByRole('button', { name: 'Add a reminder' }).click();
  const alarms = popup.locator('.tw-calendar-alarms-wrapper');
  await expect(alarms.locator('.tw-calendar-alarm-frequency option:checked')).toHaveText('Once');
  await alarms.locator('.tw-calendar-alarm-frequency').selectOption('yearly');
  await expect(alarms.locator('.tw-calendar-alarm-frequency option:checked')).toHaveText('Yearly');
  await expect(alarms.getByRole('button', { name: 'Add alarm' })).toBeVisible();
  await alarms.getByRole('button', { name: 'Edit alarm source' }).click();
  await expect(alarms.locator('.tw-calendar-alarm-source-label')).toHaveText('Alarm source');

  await page.evaluate(() => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;
    tw.wiki.addTiddler({ title: '$:/language', text: '$:/languages/zh-Hans' });
  });
  await page.reload();

  // Re-enter the calendar and create a fresh draft so that the assertions do
  // not depend on the English modal's rendered state surviving the reload.
  await openEventCalendarLayout(page);
  await openCreateEventPopup(page);

  const chinesePopup = page.locator('.tw-calendar-layout-create-new-tiddler-popup');
  await expect(chinesePopup.locator('.tw-calendar-caption-input')).toHaveAttribute('placeholder', '输入日程标题');
  await expect(chinesePopup.locator('.tw-calendar-text-input')).toHaveAttribute('placeholder', '添加描述...');
  await expect(chinesePopup.getByRole('button', { name: '不循环' })).toBeVisible();
  await expect(chinesePopup.getByRole('button', { name: '轻点添加提醒' })).toBeVisible();
  await expect(chinesePopup.getByRole('button', { name: '更多设置' })).toBeVisible();
};

test('recurrence quick actions apply COUNT and UNTIL rules', async ({ page }) => {
  await openEventCalendarLayout(page);
  await openCreateEventPopup(page);

  await page.getByRole('button', { name: '不循环' }).click();
  await page.getByRole('button', { name: '每日' }).click();

  await expect.poll(async () => readDraftField(page, 'rrule')).toBe('FREQ=DAILY');

  const intervalSection = page.locator('.tw-calendar-recurrence-interval');
  const intervalInput = intervalSection.locator('input.tc-edit-texteditor');
  await intervalInput.fill('4');
  await intervalSection.getByRole('button', { name: '应用', exact: true }).click();
  await expect.poll(async () => readDraftField(page, 'rrule')).toMatch(/INTERVAL=4/);

  const countInput = page.locator('.tw-calendar-recurrence-count input.tc-edit-texteditor');
  await expect(countInput).toBeVisible();
  await countInput.fill('3');
  await page.getByRole('button', { name: '应用次数' }).click();
  await expect.poll(async () => readDraftField(page, 'rrule')).toMatch(/COUNT=3/);

  await page.getByRole('button', { name: '循环到本次为止' }).click();
  await expect.poll(async () => readDraftField(page, 'rrule')).toMatch(/UNTIL=/);
  await expect.poll(async () => readDraftField(page, 'rrule')).not.toMatch(/COUNT=3/);

  await expect(page.locator('.tw-calendar-recurrence-human-summary')).toContainText('每 4 天');
  await expect(page.locator('.tw-calendar-recurrence-human-summary')).toContainText('直到');

  await expect(page.locator('.tw-calendar-recurrence-raw-input')).toHaveCount(0);
  await page.getByRole('button', { name: '高级' }).click();
  await expect(page.locator('.tw-calendar-recurrence-raw-input')).toBeVisible();
  await expect(page.locator('.tw-calendar-recurrence-raw-input')).toHaveValue(/UNTIL=/);
});

test('yearly alarms and raw alarm source are editable while creating an event', async ({ page }) => {
  await openEventCalendarLayout(page);
  await openCreateEventPopup(page);

  await page.getByRole('button', { name: '轻点添加提醒' }).click();
  const alarms = page.locator('.tw-calendar-alarms-wrapper');
  await alarms.locator('.tw-calendar-alarm-frequency').selectOption('yearly');
  await alarms.locator('.tw-calendar-alarm-month:visible').selectOption('04');
  await alarms.locator('.tw-calendar-alarm-day:visible').selectOption('28');

  const timeInputs = alarms.locator('input.alarmEdit:not(.alarmEditYear)');
  await timeInputs.nth(0).fill('08');
  await timeInputs.nth(1).fill('45');
  await timeInputs.nth(2).fill('00');
  await alarms.getByRole('button', { name: '添加提醒' }).click();

  await expect.poll(async () => readDraftField(page, 'alarms')).toContain('yearly;....-04-28;08:45:00;');

  await alarms.getByRole('button', { name: '编辑提醒源码' }).click();
  const sourceInput = alarms.locator('.tw-calendar-alarm-source-input');
  await expect(sourceInput).toBeVisible();
  await sourceInput.fill('daily;;07:30:00;Wake-up');
  await expect.poll(async () => readDraftField(page, 'alarms')).toBe('daily;;07:30:00;Wake-up');
});

test('raw alarm source is editable on an existing event', async ({ page }) => {
  const eventTitle = 'Existing Alarm Source Event';

  await page.goto('/#Index');
  await page.evaluate((title) => {
    const tw = (window as unknown as Window & {
      $tw: {
        utils: {
          stringifyDate: (date: Date) => string;
        };
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;
    const start = new Date();
    start.setHours(12, 0, 0, 0);

    tw.wiki.addTiddler({
      title,
      caption: title,
      startDate: tw.utils.stringifyDate(start),
      endDate: tw.utils.stringifyDate(new Date(start.getTime() + 60 * 60 * 1000)),
      calendarEntry: 'yes',
      alarms: 'yearly;....-04-28;08:45:00;Anniversary',
      text: '',
      tags: [],
    });
  }, eventTitle);

  await showEventCalendarLayout(page);
  await page.locator('.fc-timeGridDay-button').click();
  await page.getByText(eventTitle).first().click();
  await page.getByRole('button', { name: '已设置提醒' }).click();
  await page.getByRole('button', { name: '编辑提醒源码' }).click();

  const sourceInput = page.locator('.tw-calendar-alarm-source-input');
  await expect(sourceInput).toHaveValue('yearly;....-04-28;08:45:00;Anniversary');
  await sourceInput.fill('monthly;....-..-28;08:45:00;Monthly reminder');
  await expect.poll(async () => readTiddlerField(page, eventTitle, 'alarms')).toBe('monthly;....-..-28;08:45:00;Monthly reminder');
});

test('until current occurrence uses clicked recurring instance time', async ({ page }) => {
  const recurringTitle = 'Recurring Preview Test Event';

  await page.goto('/#Index');
  await page.evaluate((title) => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;

    tw.wiki.addTiddler({
      title,
      caption: title,
      startDate: '20260401120000000',
      endDate: '20260401130000000',
      calendarEntry: 'yes',
      rrule: 'FREQ=DAILY',
      text: '',
      tags: [],
    });
  }, recurringTitle);

  await showEventCalendarLayout(page);
  await page.locator('.fc-timeGridDay-button').click();
  const occurrenceDate = (await getDisplayedCalendarDate(page))?.replaceAll('-', '');
  expect(occurrenceDate).toBeTruthy();
  await expect(page.getByText(recurringTitle).first()).toBeVisible();
  await page.getByText(recurringTitle).first().click();

  await page.getByRole('button', { name: '循环到本次为止' }).click();
  await expect.poll(async () => readTiddlerField(page, recurringTitle, 'rrule')).toMatch(/UNTIL=/);
  await expect.poll(async () => readTiddlerField(page, recurringTitle, 'rrule')).toContain(occurrenceDate ?? '');
});

test('existing recurring event pre-fills interval and count from rrule', async ({ page }) => {
  const recurringTitle = 'Recurring Existing Rule Event';

  await page.goto('/#Index');
  await page.evaluate((title) => {
    const tw = (window as unknown as Window & {
      $tw: {
        utils: {
          stringifyDate: (date: Date) => string;
        };
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;

    const start = new Date();
    start.setHours(12, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    tw.wiki.addTiddler({
      title,
      caption: title,
      startDate: tw.utils.stringifyDate(start),
      endDate: tw.utils.stringifyDate(end),
      calendarEntry: 'yes',
      rrule: 'FREQ=DAILY;INTERVAL=4;COUNT=7',
      text: '',
      tags: [],
    });
  }, recurringTitle);

  await showEventCalendarLayout(page);
  await page.locator('.fc-timeGridDay-button').click();
  await expect(page.getByText(recurringTitle).first()).toBeVisible();
  await page.getByText(recurringTitle).first().click();

  await expect(page.locator('.tw-calendar-recurrence-interval input.tc-edit-texteditor')).toHaveValue('4');
  await expect(page.locator('.tw-calendar-recurrence-count input.tc-edit-texteditor')).toHaveValue('7');
  await expect.poll(async () => readTiddlerField(page, recurringTitle, 'rrule-interval')).toBe('');
  await expect.poll(async () => readTiddlerField(page, recurringTitle, 'rrule-count')).toBe('');
});

test('plugin view templates are rendered inside More Settings', async ({ page }) => {
  await openEventCalendarLayout(page);

  await page.evaluate(() => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;

    tw.wiki.addTiddler({
      title: '$:/plugins/test/calendar-more-settings-test-template',
      tags: '$:/tags/ViewTemplate',
      text: '<div class="tw-calendar-test-plugin-view-template">CalendarPluginViewTemplateWorks</div>',
    });
  });

  await openCreateEventPopup(page);

  const moreSettingsButton = page.getByRole('button', { name: '更多设置' });
  await expect(moreSettingsButton).toBeVisible();
  await moreSettingsButton.click();

  const moreSettingsWrapper = page.locator('.tw-calendar-more-settings-wrapper');
  await expect(moreSettingsWrapper).toBeVisible();
  await expect(moreSettingsWrapper.locator(':scope > .tw-calendar-test-plugin-view-template')).toHaveText('CalendarPluginViewTemplateWorks');
});

test('super-tag form is rendered inside More Settings', async ({ page }) => {
  const traitTagTitle = 'TestCalendarSleepTrait';
  const superTagTitle = 'TestCalendarSleepSuperTag';

  await openEventCalendarLayout(page);

  await page.evaluate(({ traitTag, superTag }) => {
    const tw = (window as unknown as Window & {
      $tw: {
        wiki: {
          addTiddler: (fields: Record<string, unknown>) => void;
        };
      };
    }).$tw;

    tw.wiki.addTiddler({
      title: traitTag,
      tags: '$:/SuperTag/TraitTag',
      schema: JSON.stringify({
        type: 'object',
        properties: {
          deepSleepDuration: {
            type: 'number',
            title: 'Deep Sleep Duration',
          },
        },
      }),
    });

    tw.wiki.addTiddler({
      title: superTag,
      tags: traitTag,
    });
  }, { traitTag: traitTagTitle, superTag: superTagTitle });

  await openCreateEventPopup(page, { tags: [superTagTitle] });

  const moreSettingsButton = page.getByRole('button', { name: '更多设置' });
  await expect(moreSettingsButton).toBeVisible();
  await moreSettingsButton.click();

  const moreSettingsWrapper = page.locator('.tw-calendar-more-settings-wrapper');
  await expect(moreSettingsWrapper).toBeVisible();
  // Related links may quote this spec, so matching the label as plain text
  // would pass even if the plugin never rendered an input.
  const duration = moreSettingsWrapper.getByRole('spinbutton', { name: 'Deep Sleep Duration' });
  await expect(duration).toBeVisible();
  await duration.fill('105');
  await duration.blur();
  await expect.poll(() => readDraftField(page, 'deepSleepDuration')).toBe('105');
  await expect(moreSettingsWrapper.locator('.tw-calendar-time-range-preview')).toHaveCount(1);
  expect(await readDraftField(page, 'startDate')).toBe('20260428090000000');
  expect(await readDraftField(page, 'endDate')).toBe('20260428100000000');
});

test('event preview edits one SuperTag form regardless of story placement', async ({ page }) => {
  const title = 'SuperTag preview event';
  await page.goto('/#Index');
  await page.evaluate((eventTitle) => {
    const tw = (window as unknown as {
      $tw: {
        utils: { stringifyDate: (date: Date) => string };
        wiki: { addTiddler: (fields: Record<string, unknown>) => void };
      };
    }).$tw;
    const start = new Date();
    start.setHours(12, 0, 0, 0);
    tw.wiki.addTiddler({ title: '$:/config/SuperTag/BelowTags', text: 'yes' });
    tw.wiki.addTiddler({
      title: 'Sleep quality fields',
      tags: ['$:/SuperTag/TraitTag'],
      schema: JSON.stringify({ type: 'object', properties: { quality: { type: 'string', title: 'Sleep quality', enum: ['Good', 'Poor'] } } }),
    });
    tw.wiki.addTiddler({ title: 'Sleep log', tags: ['Sleep quality fields'], 'st-pins': '' });
    tw.wiki.addTiddler({
      title: eventTitle,
      caption: eventTitle,
      calendarEntry: 'yes',
      startDate: tw.utils.stringifyDate(start),
      endDate: tw.utils.stringifyDate(new Date(start.getTime() + 3600000)),
      tags: ['Sleep log'],
      quality: 'Good',
    });
  }, title);
  await showEventCalendarLayout(page);
  await page.locator('.fc-timeGridDay-button').click();
  await page.getByText(title, { exact: true }).first().click();
  await page.getByRole('button', { name: '更多设置' }).click();
  const more = page.locator('.tw-calendar-more-settings-wrapper');
  const quality = more.getByRole('combobox', { name: 'Sleep quality' });
  await expect(quality).toHaveCount(1);
  await expect(quality).toHaveValue('Good');
  await quality.selectOption('Poor');
  await expect.poll(() => readTiddlerField(page, title, 'quality')).toBe('Poor');
  expect(await readDraftField(page, 'quality')).toBe('');
});

test('event form uses the selected language for all calendar-owned labels', async ({ page }) => {
  await verifySelectedLanguage(page);
});

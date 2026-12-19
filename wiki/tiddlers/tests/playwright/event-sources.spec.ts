import { expect, test } from '@playwright/test';

const provider = '$:/test/CalendarSource';
const story = 'Calendar Source Test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(({ provider, story }) => {
    $tw.wiki.addTiddler({ title: '$:/layout', text: '' });
    $tw.wiki.addTiddler({ title: '$:/plugins/linonetwo/tw-calendar/settings/24hour', text: 'yes' });
    $tw.wiki.addTiddler({
      title: provider,
      tags: ['$:/tags/Calendar/EventSource'],
      caption: 'Test check-ins',
      filter: '[<currentTiddler>get[text]split[|]]',
      text: [
        ...['09:30', '09:30', '23:59:59.999'].map((time, index) =>
          JSON.stringify({
            id: `point/${index}`,
            title: 'Test Log',
            start: `2026-10-14T${time}Z`,
            editable: false,
            extendedProps: { activityLog: true, activityLabel: 'Test point' },
          })
        ),
        JSON.stringify({
          title: 'Test Log',
          start: '2026-10-14',
          allDay: true,
          extendedProps: { activityLog: true, activityLabel: 'Date only', activityCount: 3 },
        }),
      ].join('|'),
    });
    $tw.wiki.addTiddler({ title: '$:/plugins/linonetwo/tw-calendar/settings/eventFilter', text: '[[Appointment]get[text]]' });
    $tw.wiki.addTiddler({
      title: story,
      text: `<$calendar filter="[all[]limit[0]]" eventFilter={{$:/plugins/linonetwo/tw-calendar/settings/eventFilter}} obscureFilter={{$:/test/Obscure}} initialDate="20261014090000000" timeZone="UTC" initialView="timeGridDay" height="800px" />

{{$:/plugins/linonetwo/tw-calendar/config}}`,
    });
    $tw.wiki.addTiddler({ title: 'Appointment', text: JSON.stringify({ title: 'Meeting', start: '2026-10-14T10:00', end: '2026-10-14T11:00' }) });
    $tw.wiki.addTiddler({ title: '$:/StoryList', list: [story] });
  }, { provider, story });
});

test('changing the event filter preserves navigation and refetches the selected day', async ({ page }) => {
  await expect(page.locator('.tw-calendar-event-point')).toHaveCount(3);
  await page.locator('.fc-next-button').click();
  await expect(page.locator('.fc-timegrid-col[data-date="2026-10-15"]')).toBeVisible();
  await page.evaluate(() => {
    $tw.wiki.addTiddler({ title: 'Next day', text: JSON.stringify({ title: 'Follow-up', start: '2026-10-15T10:00' }) });
    $tw.wiki.setText('$:/plugins/linonetwo/tw-calendar/settings/eventFilter', 'text', undefined, '[[Next day]get[text]]');
  });
  await expect(page.locator('.fc-timegrid-event').filter({ hasText: 'Follow-up' })).toBeVisible();
  await expect(page.locator('.fc-timegrid-col[data-date="2026-10-15"]')).toBeVisible();
});

test('obscureFilter hides check-in labels and counts in the day view', async ({ page }) => {
  const calendar = page.locator('.fc-view-harness');
  await expect(calendar).toContainText('Test point');
  await page.evaluate(() => $tw.wiki.addTiddler({ title: '$:/test/Obscure', text: '[match[Test Log]]' }));
  await expect(calendar.locator('.fc-event-title-occupied')).toHaveCount(4);
  await expect(calendar).not.toContainText(/Test point|Date only|×3/);
  await expect(calendar).toContainText('Meeting');
  await page.locator('.tw-calendar-event-point').nth(1).click();
  expect(await page.evaluate(() => $tw.wiki.getTiddlerList('$:/StoryList'))).not.toContain('Test Log');
});

test('JSON projections cannot preview or edit unrelated tiddlers with matching titles', async ({ page }) => {
  await page.evaluate(() => {
    $tw.wiki.addTiddler({ title: 'Meeting', text: 'Private note', caption: 'Secret' });
    $tw.wiki.setText('Appointment', 'text', undefined, JSON.stringify({
      title: 'Meeting', start: '2026-10-14T11:00', editable: true, startEditable: true, rrule: 'bad rule',
    }));
  });
  const meeting = page.locator('.fc-timegrid-event').filter({ hasText: 'Meeting' });
  await expect(meeting).toContainText('11:00');
  await expect(meeting).not.toHaveClass(/fc-event-draggable/);
  await expect(meeting).not.toContainText(/Private note|Secret/);
  await meeting.click();
  await expect(page.locator('.tiddlywiki-calendar-widget-event-preview')).toHaveCount(0);
});

test('registered sources toggle without losing the viewed day or manual appointments', async ({ page }) => {
  const checkbox = page.getByRole('checkbox', { name: 'Test check-ins' });
  const points = page.locator('.tw-calendar-event-point');
  const appointment = page.locator('.fc-timegrid-event').filter({ hasText: 'Meeting' });
  await expect(points).toHaveCount(3);
  await checkbox.uncheck();
  await expect(points).toHaveCount(0);
  await expect(appointment).toBeVisible();
  expect(await page.evaluate(() => $tw.wiki.getTiddlerList('$:/plugins/linonetwo/tw-calendar/settings/disabledEventSources'))).toContain(provider);
  await checkbox.check();
  await expect(points).toHaveCount(3);
  await page.evaluate(title => {
    $tw.wiki.setText(title, 'filter', undefined, '[[Missing record]]');
  }, provider);
  await expect(points).toHaveCount(0);
  await expect(appointment).toBeVisible();
});

test('points share collision layout, have no hour block or list range, and navigate to the log', async ({ page }) => {
  const points = page.locator('.tw-calendar-event-point');
  await expect(points.locator('.fc-daygrid-event-dot')).toHaveCount(3);
  await expect(page.locator('.fc-daygrid-event').filter({ hasText: 'Date only' })).toContainText('×3');
  const boxes = await points.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes[0].x).not.toBe(boxes[1].x);
  const meeting = page.locator('.fc-timegrid-event').filter({ hasText: 'Meeting' });
  expect(boxes[0].height).toBeLessThan(await meeting.evaluate(element => element.getBoundingClientRect().height / 2));
  await page.locator('.fc-next-button').click();
  await expect(points).toHaveCount(0);
  await page.locator('.fc-prev-button').click();
  await page.locator('.fc-dayGridMonth-button').click();
  await expect(page.locator('.fc-daygrid-dot-event').filter({ hasText: 'Test point' })).toHaveCount(3);
  await page.locator('.fc-listWeek-button').click();
  const rows = page.locator('.fc-list-event').filter({ hasText: 'Test point' });
  await expect(rows.locator('.fc-list-event-time')).toHaveText([/0?9:30$/, /0?9:30$/, /^23:59$/]);
  await page.locator('.fc-timeGridDay-button').click();
  // The second simultaneous point sits in front of the first in FullCalendar's overlap layout.
  await points.nth(1).click();
  await expect(page.locator('[data-tiddler-title="Test Log"]')).toBeVisible();
});

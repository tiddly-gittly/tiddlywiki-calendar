// After `pnpm exec tiddlywiki-plugin-dev build --output dist`: node tests/agent.cjs
const assert = require('node:assert/strict');
const tw = require('tiddlywiki').TiddlyWiki();
const plugin = require('../dist/$__plugins_linonetwo_tw-calendar.json');
tw.preloadTiddler(plugin);
tw.boot.argv = [require('node:path').join(__dirname, 'empty'), '--version'];
tw.boot.boot(() => {
  const { wiki, utils } = tw;
  const prompt = role => {
    const titles = wiki.filterTiddlers(`[all[tiddlers+shadows]tag[$:/tags/AI/Prompt/${role}]!is[draft]]`);
    assert.equal(titles.length, 1);
    assert.equal(wiki.getShadowSource(titles[0]), plugin.title);
    const { fields } = wiki.getTiddler(titles[0]);
    assert.equal(fields.language, 'zh-Hans');
    return fields;
  };
  const overview = prompt('Describe');
  const source = prompt('DataSource');
  const action = prompt('Actions');
  assert.match(overview.text, /日历.*日程/);
  assert.equal(wiki.getTiddlersWithTag('$:/tags/AI/Tool').length, 0);
  assert.match(wiki.renderTiddler('text/plain', action.title), /caption.*startDate.*endDate/);
  assert.equal(wiki.filterTiddlers('[calendarEntry[yes]]').length, 0);

  const add = (title, start, end, extra) => wiki.addTiddler({
    title, calendarEntry: 'yes', startDate: utils.stringifyDate(start), endDate: utils.stringifyDate(end), ...extra,
  });
  const query = filter => Array.from(wiki.filterTiddlers(filter));
  // These weeks straddle the spring and autumn clock changes in New York.
  const now = tw.macros.now.run;
  for (const today of [new Date(2026, 2, 10, 0, 15), new Date(2026, 10, 4, 23, 45)]) {
    tw.macros.now.run = format => utils.formatDateString(today, format);
    const local = (offset, hour = 0) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hour);
    add('Before', local(-7, 20), local(-6));
    add('Overnight', local(-7, 23), local(-6, 1));
    add('Today', local(0, 8), local(0, 9));
    add('First day', local(-6), local(-6, 1));
    add('Tomorrow', local(1), local(1, 1));
    add('Draft', local(0, 7), local(0, 8), { 'draft.of': 'Today' });
    assert.deepEqual(query(source.filter), ['Overnight', 'First day', 'Today']);
  }
  tw.macros.now.run = now;
  for (const name of ['Before', 'Overnight', 'Today', 'First day', 'Tomorrow', 'Draft']) wiki.deleteTiddler(name);

  // Execute the actual example supplied to the agent, not a test-only copy.
  const range = source.text.split('\n').find(line => line.startsWith('[all['));
  add('March', new Date(2026, 2, 7), new Date(2026, 2, 8));
  add('April', new Date(2026, 3, 7), new Date(2026, 3, 7, 1));
  add('May', new Date(2026, 4, 6, 23), new Date(2026, 4, 7, 1));
  add('After', new Date(2026, 4, 7), new Date(2026, 4, 7, 1));
  assert.deepEqual(query(range), ['April', 'May']);
  assert.deepEqual(query(range.replace('04-07', '03-01').replace('05-07', '04-01')), ['March']);

  // Two ordinary entries may share a time. Use the same title prefix as the calendar UI.
  wiki.addTiddler({ title: `${plugin.title}/settings/prefix`, text: 'Agenda/' });
  const invoke = variables => wiki.invokeActionString(`{{${action.title}}}`, null, variables, { parentWidget: tw.rootWidget });
  const times = { startDate: '2026-05-07T08:00:00+08:00', endDate: '2026-05-07T08:30:00+08:00' };
  invoke({ ...times, caption: '早餐' });
  invoke({ ...times, caption: '听播客' });
  const created = query('[prefix[Agenda/]calendarEntry[yes]sort[title]]').map(title => wiki.getTiddler(title).fields);
  assert.deepEqual(created.map(entry => entry.caption), ['早餐', '听播客']);
  for (const entry of created) {
    assert.equal(entry.startDate, '20260507000000000');
    assert.equal(entry.endDate, '20260507003000000');
    assert.equal(entry.status, undefined);
  }
  console.log('Calendar introductions, week and month filters, and native create action OK');
});

// After `pnpm exec tiddlywiki-plugin-dev build --output dist`: node tests/agent.cjs
const assert = require('node:assert/strict');
const tw = require('tiddlywiki').TiddlyWiki();
const plugin = require('../dist/$__plugins_linonetwo_tw-calendar.json');
tw.preloadTiddler(plugin);
tw.boot.argv = [require('node:path').join(__dirname, 'empty'), '--version'];
tw.boot.boot(() => {
  const wiki = tw.wiki;
  function fields(role) {
    const title = `${plugin.title}/agent/${role}`;
    assert.equal(wiki.getShadowSource(title), plugin.title);
    const data = wiki.getTiddler(title).fields;
    assert.equal(data.language, 'zh-Hans');
    return data;
  }
  for (const role of ['Describe', 'DataSource', 'Actions']) {
    const prompt = fields(role);
    assert.deepEqual(Array.from(prompt.tags), [`$:/tags/AI/Prompt/${role}`]);
    assert.equal(prompt.type, 'text/plain');
    assert.ok(prompt.text.trim());
  }
  // A host can load the overview by tag without knowing the plugin's file layout.
  const overview = wiki.filterTiddlers('[all[tiddlers+shadows]tag[$:/tags/AI/Prompt/Describe]!is[draft]]');
  assert.deepEqual(Array.from(overview, title => wiki.getTiddlerText(title)), [fields('Describe').text]);
  assert.ok(fields('Describe').text.length < 100);
  assert.match(fields('Describe').text, /默认日历.*单次.*确认.*暂定/);
  assert.doesNotMatch(fields('Describe').text, /tw_calendar_|DataSource|Actions|Tool|\$:\/|filter:/);
  for (const term of ['日历', '日程', '冲突']) assert.ok(fields('Window').description.includes(term));
  assert.ok(fields('Hold').description.includes('暂定'));
  for (const role of ['Window', 'Hold']) {
    const tool = fields(role);
    assert.deepEqual(Array.from(tool.tags), ['$:/tags/AI/Tool']);
    assert.equal(tool.name, `tw_calendar_${role.toLowerCase()}`);
    assert.equal(tool.kind, 'module');
    assert.equal(tw.modules.titles[tool.module].moduleType, 'tidgi-ai-tool');
    const schema = JSON.parse(tool.parameters);
    assert.equal(schema.type, 'object');
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.required, role === 'Hold' ? ['label', 'start', 'end'] : ['start', 'end']);
    assert.ok(fields('Actions').text.includes(`${tool.name}({${schema.required.join(', ')}})`));
    for (const key of ['start', 'end']) assert.deepEqual(schema.properties[key], { type: 'string', maxLength: 24 });
    if (role === 'Hold') assert.deepEqual(schema.properties.label, { type: 'string', minLength: 1, maxLength: 100 });
  }
  function invoke(role, input) {
    return tw.modules.execute(fields(role).module).execute(input, { $tw: tw });
  }
  const range = { start: '2026-08-25T00:00:00Z', end: '2026-08-26T00:00:00Z' };
  const add = (title, extra) => wiki.addTiddler({
    title, calendarEntry: 'yes', startDate: '20260824230000000', endDate: '20260825010000000', text: 'private', ...extra,
  });
  add('Crosses midnight');
  add('Ends at start', { endDate: '20260825000000000' });
  add('Starts at end', { startDate: '20260826000000000', endDate: '20260826010000000' });
  add('Recurring', { rrule: 'FREQ=DAILY' });
  add('Draft', { 'draft.of': '' });
  add('$:/private');
  add('Invalid', { startDate: '20260800000000000' });
  const source = wiki.filterTiddlers(fields('DataSource').filter);
  assert.ok(source.includes('Crosses midnight') && !source.includes('Draft') && !source.includes('$:/private'));
  const read = () => invoke('Window', range);
  assert.deepEqual(Array.from(read().events, e => e.label), ['Crosses midnight']);
  assert.equal(read().events[0].startsEarlier, true);
  assert.equal(read().events[0].start, '2026-08-25T00:00:00.000Z');
  assert.equal(read().events[0].end, '2026-08-25T01:00:00.000Z');
  assert.ok(!JSON.stringify(read()).includes('private'));
  assert.throws(() => invoke('Window', { ...range, start: '2026-02-30T00:00:00Z' }));
  assert.throws(() => invoke('Window', { ...range, end: '2027-01-01T00:00:00Z' }));
  const hold = { ...range, label: '复盘', end: '2026-08-25T01:00:00Z' };
  assert.throws(() => invoke('Hold', { ...hold, label: '{{secret}}' }));
  assert.throws(() => invoke('Hold', { ...hold, end: hold.start }));
  assert.throws(() => invoke('Hold', { ...hold, end: range.end }));
  const saved = invoke('Hold', hold);
  assert.equal(saved.created, true);
  assert.equal(wiki.getTiddler(saved.title).fields.status, 'tentative');
  assert.equal(invoke('Hold', hold).created, false);
  assert.equal(read().events.length, 2);
  for (let i = 0; i < 20; i++) add(`Extra ${i}`);
  assert.equal(read().events.length, 20);
  assert.equal(read().truncated, true);
  console.log('Calendar guide, overlap, projection and tentative holds OK');
});

describe('Calendar agent', function() {
  const plugin = '$:/plugins/linonetwo/tw-calendar';
  const source = $tw.wiki.getTiddler(`${plugin}/agent/DataSource`).fields;
  const action = $tw.wiki.getTiddler(`${plugin}/agent/Actions`);
  const demo = $tw.wiki.getTiddler('CalendarAgentExample').fields;
  const times = { startDate: demo['breakfast-start'], endDate: demo['breakfast-end'] };

  it('publishes optional local dates and required event parameters', function() {
    for (const role of ['Describe', 'DataSource', 'Actions']) {
      const title = `${plugin}/agent/${role}`;
      expect($tw.wiki.getTiddlersWithTag(`$:/tags/AI/Prompt/${role}`)).toContain(title);
      expect($tw.wiki.getTiddler(title).fields.language).toBe('zh-Hans');
    }
    const query = JSON.parse(source.parameters);
    const create = JSON.parse(action.fields.parameters);
    expect(source.description).toMatch(/startDate.*endDate.*YYYY-MM-DD/);
    expect(action.fields.description).toMatch(/caption.*startDate.*endDate.*ISO 8601/);
    expect(query.required || []).toEqual([]);
    expect(create.required).toEqual(['caption', 'startDate', 'endDate']);
    expect(source.parameters + action.fields.parameters).not.toContain('"format"');
    for (const field of ['startDate', 'endDate']) {
      expect(demo.from).toMatch(query.properties[field].pattern);
      expect(times[field]).toMatch(create.properties[field].pattern);
      expect('2026-03-06T08:00:00').not.toMatch(create.properties[field].pattern);
    }
  });

  it('queries the demo trips by overlap with the same filter for all date ranges', function() {
    const query = variables => $tw.wiki.filterTiddlers(source.filter, $tw.rootWidget.makeFakeWidgetWithVariables(variables));
    const trips = ['CalendarAgentExample/Outbound', 'CalendarAgentExample/Meeting', 'CalendarAgentExample/Return'];
    spyOn($tw.macros.now, 'run').and.returnValue(demo.to);
    expect(query()).toEqual(trips);
    expect(query({ startDate: demo.to })).toEqual([trips[2]]);
    expect(query({ startDate: demo.to, endDate: demo.to })).toEqual([trips[2]]);
    expect(query({ startDate: '2026-03-11', endDate: demo.to })).toEqual([]);
    expect(query({ endDate: '2026-03-07' })).toEqual(trips.slice(0, 2));
    expect(query({ startDate: '2026-03-06', endDate: '2026-03-07' })).toEqual([trips[1]]);
    expect($tw.wiki.renderTiddler('text/plain', 'CalendarAgentExample')).toMatch(/去程列车[\s\S]*项目交流会[\s\S]*返程列车/);
  });

  it('excludes events only touching either local midnight and ignores drafts', function() {
    const wiki = new $tw.Wiki();
    const midnight = day => $tw.utils.stringifyDate(new Date(2026, 2, day));
    for (const day of [3, 4, 10, 11]) {
      wiki.addTiddler({ title: String(day), calendarEntry: 'yes', startDate: midnight(day), endDate: midnight(day + 1) });
    }
    wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler('4'), { title: 'Draft', 'draft.of': '4' }));
    spyOn($tw.macros.now, 'run').and.returnValue('2026-03-10');
    expect(wiki.filterTiddlers(source.filter)).toEqual(['4', '10']);
  });

  it('creates distinct events at the same time using the configured title prefix', function() {
    const wiki = new $tw.Wiki();
    wiki.addTiddler(action);
    wiki.addTiddler({ title: `${plugin}/settings/prefix`, text: 'Agenda/' });
    const create = variables => wiki.invokeActionString(`{{${action.fields.title}}}`, null, variables, { parentWidget: $tw.rootWidget });
    create(times);
    create({ ...times, caption: '缺少时区', startDate: '2026-03-05T08:00:00' });
    create({ ...times, caption: '早餐' });
    create({ ...times, caption: '听播客' });
    const titles = wiki.filterTiddlers('[prefix[Agenda/]calendarEntry[yes]sort[title]]');
    const entries = titles.map(title => wiki.getTiddler(title).fields);
    expect(entries.map(entry => entry.caption)).toEqual(['早餐', '听播客']);
    for (const entry of entries) {
      expect(entry.startDate).toBe('20260306000000000');
      expect(entry.endDate).toBe('20260306003000000');
      expect(entry.status).toBeUndefined();
    }
  });
});

describe('Calendar agent', function() {
  const plugin = '$:/plugins/linonetwo/tw-calendar';
  const source = $tw.wiki.getTiddler(`${plugin}/agent/DataSource`).fields;
  const action = $tw.wiki.getTiddler(`${plugin}/agent/Actions`);
  let wiki;
  beforeEach(function() {
    wiki = new $tw.Wiki();
  });

  function add(title, start, end, extra) {
    wiki.addTiddler({
      title, calendarEntry: 'yes', startDate: $tw.utils.stringifyDate(start), endDate: $tw.utils.stringifyDate(end), ...extra,
    });
  }

  it('publishes a Chinese overview, date source and create action', function() {
    for (const role of ['Describe', 'DataSource', 'Actions']) {
      const title = `${plugin}/agent/${role}`;
      expect($tw.wiki.getTiddlersWithTag(`$:/tags/AI/Prompt/${role}`)).toEqual([title]);
      expect($tw.wiki.getTiddler(title).fields.language).toBe('zh-Hans');
    }
    expect($tw.wiki.getTiddlerText(`${plugin}/agent/Describe`)).toMatch(/日历.*日程/);
    expect(source.description).toMatch(/七.*今天.*跨日/);
    for (const variable of ['caption', 'startDate', 'endDate']) {
      expect(action.fields.description).toContain(variable);
    }
    expect(action.fields.description).toContain('ISO 8601');
    expect($tw.wiki.getTiddlersWithTag('$:/tags/AI/Tool')).toEqual([]);
  });

  it('finds events overlapping the last seven local days, including today', function() {
    const now = spyOn($tw.macros.now, 'run');
    for (const today of [new Date(2026, 2, 10, 0, 15), new Date(2026, 10, 4, 23, 45)]) {
      now.and.callFake(format => $tw.utils.formatDateString(today, format));
      const local = (offset, hour = 0) => new Date(2026, today.getMonth(), today.getDate() + offset, hour);
      add('Before', local(-7, 20), local(-6));
      add('Overnight', local(-7, 23), local(-6, 1));
      add('Today', local(0, 8), local(0, 9));
      add('First day', local(-6), local(-6, 1));
      add('Tomorrow', local(1), local(1, 1));
      add('Draft', local(0, 7), local(0, 8), { 'draft.of': 'Today' });
      expect(wiki.filterTiddlers(source.filter)).toEqual(['Overnight', 'First day', 'Today']);
    }
  });

  it('runs the published date range example with an exclusive upper bound', function() {
    const range = source.text.split('\n').find(line => line.startsWith('[all['));
    add('March', new Date(2026, 2, 7), new Date(2026, 2, 8));
    add('April', new Date(2026, 3, 7), new Date(2026, 3, 7, 1));
    add('May', new Date(2026, 4, 6, 23), new Date(2026, 4, 7, 1));
    add('After', new Date(2026, 4, 7), new Date(2026, 4, 7, 1));
    expect(wiki.filterTiddlers(range)).toEqual(['April', 'May']);
    expect(wiki.filterTiddlers(range.replace('04-07', '03-01').replace('05-07', '04-01'))).toEqual(['March']);
  });

  it('creates distinct events at the same time using the configured title prefix', function() {
    wiki.addTiddler(action);
    wiki.addTiddler({ title: `${plugin}/settings/prefix`, text: 'Agenda/' });
    expect(wiki.renderTiddler('text/plain', action.fields.title)).toContain('2026-05-07T08:00:00+08:00');
    expect(wiki.filterTiddlers('[calendarEntry[yes]]')).toEqual([]);
    for (const caption of ['早餐', '听播客']) {
      const variables = { caption, startDate: '2026-05-07T08:00:00+08:00', endDate: '2026-05-07T08:30:00+08:00' };
      wiki.invokeActionString(`{{${action.fields.title}}}`, null, variables, { parentWidget: $tw.rootWidget });
    }
    const titles = wiki.filterTiddlers('[prefix[Agenda/]calendarEntry[yes]sort[title]]');
    const entries = titles.map(title => wiki.getTiddler(title).fields);
    expect(entries.map(entry => entry.caption)).toEqual(['早餐', '听播客']);
    for (const entry of entries) {
      expect(entry.startDate).toBe('20260507000000000');
      expect(entry.endDate).toBe('20260507003000000');
      expect(entry.status).toBeUndefined();
    }
  });
});

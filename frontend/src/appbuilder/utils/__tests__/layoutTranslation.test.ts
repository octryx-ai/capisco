import { describe, expect, it } from 'vitest';
import { layoutTextLocations, listKey, pageKey, translatableListItems, translateLayout } from '../layoutTranslation';

// The same example as LayoutTextsTest.java - both sides must find the same texts at the same places.
const LAYOUT = {
  settings: { title: 'Ticket work' },
  containers: [{
    id: 'tabs', sectionTabs: '[{"id":"overview","label":"Overview"}]',
    components: [
      { id: 'decision', type: 'recordsummary', content: 'Decision',
        properties: { fields: '[{"field":"summary","label":"Assistant summary"}]', emptyText: 'No decision yet',
          sourceNotice: '{{queries.x.data[0].note}}', queryName: 'ticketDecision' } },
      { id: 'grid', type: 'aggrid', content: 't:tickets.ws.list',
        properties: { columnConfigs: '{"amount":{"field":"amount","title":"Amount"}}', seriesLabels: '{"others":"Other orders"}' } },
      { id: 'raw', type: 'html', content: '<div>Not a text to translate</div>' },
      { id: 'act', type: 'select', properties: { options: '[{"value":"MARK","label":"Escalate"}]', label: 'Decide', helpText: '123' } }
    ]
  }]
};

describe('layout translation', () => {
  it('finds every text at the same readable place as the backend', () => {
    const found = Object.fromEntries(layoutTextLocations(LAYOUT).map(f => [f.location, f.text]));
    expect(found).toEqual({
      'settings.title': 'Ticket work',
      'tabs.sectionTabs.overview.label': 'Overview',
      'decision.content': 'Decision',
      'decision.fields.summary.label': 'Assistant summary',
      'decision.emptyText': 'No decision yet',
      'grid.columnConfigs.amount.title': 'Amount',
      'grid.seriesLabels.others': 'Other orders',
      'act.options.MARK.label': 'Escalate',
      'act.label': 'Decide'
    });
  });

  it('builds the same readable keys as the backend', () => {
    expect(pageKey('Ticket Handling (v2)', 'decision.fields.summary.label'))
      .toBe('page.ticket-handling-v2.decision.fields.summary.label');
    expect(pageKey('Übersicht Groß', 'x.title')).toBe('page.uebersicht-gross.x.title');
    expect(listKey('Ticket Work Status', 'in_progress', 'display')).toBe('list.ticket-work-status.in_progress.display');
  });

  it('points list texts at their translation only where one is registered', () => {
    const items = translatableListItems('Ticket Work Status', [
      { sourceValue: 'open', displayValue: 'Open', textValue: 'Open ticket' },
      { sourceValue: 'done', displayValue: 'Done', textValue: 't:tickets.status.done' }
    ], key => key === 'list.ticket-work-status.open.display');
    expect(items[0]).toEqual({ sourceValue: 'open', displayValue: 't:list.ticket-work-status.open.display', textValue: 'Open ticket' });
    expect(items[1].textValue).toBe('t:tickets.status.done');
  });

  it('puts in the translations it has and leaves the rest as typed', () => {
    const fr: Record<string, string> = {
      'page.ticket-work.decision.fields.summary.label': 'Résumé de l\'assistant',
      'page.ticket-work.act.options.MARK.label': 'Escalader',
      'page.ticket-work.settings.title': 'Traitement des tickets'
    };
    const out: any = translateLayout(LAYOUT, 'Ticket work', key => fr[key]);
    expect(out.settings.title).toBe('Traitement des tickets');
    const [decision, , , act] = out.containers[0].components;
    expect(JSON.parse(decision.properties.fields)[0].label).toBe('Résumé de l\'assistant');
    expect(JSON.parse(act.properties.options)[0]).toEqual({ value: 'MARK', label: 'Escalader' });
    expect(act.properties.label).toBe('Decide');
    expect(decision.properties.sourceNotice).toBe('{{queries.x.data[0].note}}');
    expect((LAYOUT as any).settings.title).toBe('Ticket work');
  });
});

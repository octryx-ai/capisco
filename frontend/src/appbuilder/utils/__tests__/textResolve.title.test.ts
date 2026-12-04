import { substituteVarsInTitle, resolveI18n } from '../textResolve';

it('uses the translated menu label and preserves the configured fallback for unavailable keys', () => {
  const t = (key: string, options: any) => key === 'workbench.tickets' ? 'Support tickets' : options.defaultValue;
  expect(resolveI18n('t:workbench.tickets',t,'Tickets')).toBe('Support tickets');
  expect(resolveI18n('t:missing.menu',t,'Help Desk')).toBe('Help Desk');
  expect(resolveI18n('t:missing.menu',t)).toBe('missing.menu');
});

/**
 * Tile titles often add labels that refer to the selected row. Without a selection those labels are left out
 * instead of standing there empty ("... - Interval: , Timestamp: ").
 */
describe('substituteVarsInTitle', () => {
  beforeEach(() => {
    (window as any).appBuilderPageParams = {};
    (window as any).appBuilderPageFilters = {};
    (window as any).appBuilderActionInputs = {};
    // ${user.*} reads the logged-in user from localStorage - without an entry
    // the placeholder is empty, and that is exactly what is checked here.
    localStorage.removeItem('user_data');
  });

  const SCORE = 'Score Histogram - Interval: ${measure_interval}, Timestamp: ${run_timestamp}';

  it('leaves the bare name standing when no addition has a value', () => {
    expect(substituteVarsInTitle(SCORE, {})).toBe('Score Histogram');
  });

  it('keeps filled additions with their labels', () => {
    expect(substituteVarsInTitle(SCORE, { measure_interval: 'DAY', run_timestamp: '2026-08-15' }))
      .toBe('Score Histogram - Interval: DAY, Timestamp: 2026-08-15');
  });

  it('drops only the empty addition and the separator before it', () => {
    expect(substituteVarsInTitle(SCORE, { measure_interval: 'DAY' }))
      .toBe('Score Histogram - Interval: DAY');
    expect(substituteVarsInTitle(SCORE, { run_timestamp: '2026-08-15' }))
      .toBe('Score Histogram - Timestamp: 2026-08-15');
  });

  it('removes empty additions in brackets together with the brackets', () => {
    const t = 'Sales Statistics by Region (Interval: ${measure_interval}) - Revision: ${run_revision}';
    expect(substituteVarsInTitle(t, {})).toBe('Sales Statistics by Region');
    expect(substituteVarsInTitle(t, { measure_interval: 'DAY' }))
      .toBe('Sales Statistics by Region (Interval: DAY)');
  });

  // The hyphen in "Non-Closed" is part of the word, not the separator between
  // name and addition - otherwise the title breaks apart mid-word.
  it('does not split hyphens inside a word', () => {
    expect(substituteVarsInTitle('All Non-Closed Tickets for ${user.tenant.name}', {}))
      .toBe('All Non-Closed Tickets for');
  });

  it('leaves titles without placeholders untouched', () => {
    expect(substituteVarsInTitle('Order Analysis - Overview')).toBe('Order Analysis - Overview');
  });

  it('takes values from page parameters too', () => {
    (window as any).appBuilderPageParams = { project_id: '1001' };
    expect(substituteVarsInTitle('Comments on Project ID ${param.project_id}', {}))
      .toBe('Comments on Project ID 1001');
  });

  it('keeps an addition as soon as one of its placeholders has a value', () => {
    expect(substituteVarsInTitle('Orders - Entity: ${entity} ${entity_id}', { entity: 'PROJECT' }))
      .toBe('Orders - Entity: PROJECT');
  });

  it('appends no separator to an empty title', () => {
    expect(substituteVarsInTitle('${a}, ${b}', {})).toBe('');
    expect(substituteVarsInTitle('', {})).toBe('');
    expect(substituteVarsInTitle(undefined, {})).toBe('');
  });
});

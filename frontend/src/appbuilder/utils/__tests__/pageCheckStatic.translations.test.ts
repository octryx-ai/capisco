import { describe, it, expect } from 'vitest';
import { checkStatic } from '../pageCheckStatic';
import { page, rules, grid } from './pageCheckStaticFixtures';

describe('missing translation', () => {
  const languages = [{ code: 'en', name: 'English', isDefault: true }, { code: 'es', name: 'Español' }];

  it('reports as an error when the key is missing in the default language', () => {
    const findings = checkStatic(
      page(grid({ columnConfigs: JSON.stringify({ eventid: { field: 'eventid', title: 't:orders.eventid' } }) })),
      { languages, translations: { en: [], es: ['orders.eventid'] } }
    );
    const finding = findings.find(f => f.rule === 'translationMissing');
    expect(finding).toBeDefined();
    expect(finding!.severity).toBe('error');
    expect(finding!.values.key).toBe('orders.eventid');
  });

  it('reports as a hint when only a further language is missing', () => {
    const findings = checkStatic(
      page({ id: 'title', type: 'heading', content: 't:page.title', properties: {} }),
      { languages, translations: { en: ['page.title'], es: [] } }
    );
    expect(findings.find(f => f.rule === 'translationMissing')!.severity).toBe('hint');
  });

  it('stays silent when the key is present everywhere', () => {
    expect(rules(
      page({ id: 'title', type: 'heading', content: 't:page.title', properties: {} }),
      { languages, translations: { en: ['page.title'], es: ['page.title'] } }
    )).not.toContain('translationMissing');
  });

  it('does not take a "t:" in mid-text for a key', () => {
    // "font: 18px" and similar styles contain that character sequence all the time.
    expect(rules(
      page({ id: 'text', type: 'text', content: 'Reason: t:light', properties: { style: 'font-size:18px' } }),
      { languages, translations: { en: [], es: [] } }
    )).not.toContain('translationMissing');
  });

  it('stays silent without a set of languages', () => {
    expect(rules(page({ id: 'title', type: 'heading', content: 't:page.title', properties: {} })))
      .not.toContain('translationMissing');
  });
});

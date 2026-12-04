import { describe, expect, it } from 'vitest';
import { translationHint, translationsOf } from '../displayText';

// The panel's t: returns the default text with {{key}} filled in, like i18next without a bundle.
const t = (_key: string, options?: any) => String(options?.defaultValue ?? '').replace('{{key}}', options?.key ?? '');

describe('translation hint under a "t:" title', () => {
  it('shows each loaded language from its own bundle (flat database keys)', () => {
    const store = { en: { core: { 'di.regions': 'Regions' } }, fr: { core: { 'di.regions': 'Régions' } } };
    expect(translationHint('t:di.regions', t, store)).toBe('Key t:di.regions · EN: Regions · FR: Régions');
  });

  it('never shows the English fallback as French when the French bundle lacks the key', () => {
    const store = { en: { core: { 'di.regions': 'Regions' } }, fr: { core: { 'other.key': 'Autre' } } };
    expect(translationHint('t:di.regions', t, store)).toBe('Key t:di.regions · EN: Regions · FR: no translation yet');
    expect(translationsOf('t:di.regions', store)).toEqual([{ lng: 'en', text: 'Regions' }]);
  });

  it('leaves a language out entirely while its bundle is not loaded', () => {
    const store = { en: { core: { 'di.regions': 'Regions' } }, fr: { core: {}, translation: {} } };
    expect(translationHint('t:di.regions', t, store)).toBe('Key t:di.regions · EN: Regions');
    expect(translationHint('t:di.regions', t, {})).toBe('Key t:di.regions');
  });

  it('finds nested keys and keys in any namespace of the language', () => {
    const store = { en: { reports: { di: { regions: 'Regions' } } }, fr: { core: { x: 'y' }, reports: { 'di.regions': 'Régions' } } };
    expect(translationsOf('t:di.regions', store)).toEqual([{ lng: 'en', text: 'Regions' }, { lng: 'fr', text: 'Régions' }]);
  });

  it('is empty for plain text', () => {
    expect(translationHint('Regions', t, { en: { core: { Regions: 'x' } } })).toBe('');
  });
});

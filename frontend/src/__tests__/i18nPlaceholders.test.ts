/**
 * Every {{placeholder}} in a call's English default must be supplied by that call, and the default must carry the same
 * {{names}} as its English seed row. The single-brace {name} spelling is not checked here: its run-time behaviour is
 * pinned by translationPlaceholders.test.js.
 */
import { describe, it, expect } from 'vitest';
import { placeholdersOf, seedTranslations, translationCorpus } from './support/i18nCorpus';

const corpus = translationCorpus();
const en = seedTranslations('en');

describe('i18n placeholders are filled and agree with the seed', () => {
  it('has actually read the sources and the seed', () => {
    expect(corpus.files).toBeGreaterThan(300);
    expect(corpus.literal.filter(c => c.defaultValue !== null).length).toBeGreaterThan(1000);
    expect(Object.keys(en).length).toBeGreaterThan(2000);
  });

  it('supplies every placeholder its English default asks for', () => {
    const unfilled = corpus.literal
      .filter(call => call.defaultValue !== null)
      .map(call => ({
        call,
        missing: placeholdersOf(call.defaultValue as string).filter(n => !call.supplied.has(n))
      }))
      .filter(entry => entry.missing.length > 0);

    expect(
      unfilled.length,
      'calls that would print raw braces:\n' +
      unfilled.map(e => `  ${e.call.key}  needs {{${e.missing.join('}}, {{')}}}  (${e.call.where})`)
        .join('\n')
    ).toBe(0);
  });

  it('keeps a call default and its English seed row on the same placeholders', () => {
    const drifted = corpus.literal
      .filter(call => call.defaultValue !== null && call.key in en)
      .map(call => ({
        call,
        fromCall: placeholdersOf(call.defaultValue as string),
        fromSeed: placeholdersOf(en[call.key])
      }))
      .filter(entry => entry.fromCall.join(',') !== entry.fromSeed.join(','));

    expect(
      drifted.length,
      'call default and English seed row ask for different placeholders:\n' +
      drifted.map(e => `  ${e.call.key}  call=[${e.fromCall}] seed=[${e.fromSeed}]  (${e.call.where})`)
        .join('\n')
    ).toBe(0);
  });
});

import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CountryValue, countryAlpha2, itemCountryCode } from '../CountryValue';

let language = 'en';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language } }) }));

/** A country shows as flag, name in the viewer's language and code - for every code format. */
describe('country value', () => {
  it('reads numeric, alpha-2 and alpha-3 codes; AUT is Austria, not Australia', () => {
    expect(countryAlpha2('840')).toBe('US');
    expect(countryAlpha2('40')).toBe('AT');
    expect(countryAlpha2('no')).toBe('NO');
    expect(countryAlpha2('AUT')).toBe('AT');
    expect(countryAlpha2('Northwind Ltd')).toBeNull();
  });

  it('shows flag, name and code; the name follows the language', () => {
    const { container, rerender } = render(<CountryValue value="NO" />);
    expect(screen.getByText('Norway')).toBeTruthy();
    expect(screen.getByText('NO')).toBeTruthy();
    expect(container.querySelector('img.apb-country-flag')).toBeTruthy();
    language = 'de';
    rerender(<CountryValue value="578" />);
    expect(screen.getByText('Norwegen')).toBeTruthy();
    language = 'en';
  });

  it('keeps a value that is no country as it is', () => {
    render(<CountryValue value="0" fallbackLabel="Unknown" />);
    expect(screen.getByText('Unknown')).toBeTruthy();
  });

  it('takes the code of a mapping-list entry from its source values', () => {
    expect(itemCountryCode({ sourceValue: '840', sourceValues: ['US', 'USA'] })).toBe('US');
    expect(itemCountryCode({ sourceValue: '0', sourceValues: ['000', 'n/a'] })).toBeNull();
  });
});

import { describe, it, expect } from 'vitest';
import { canManageBrands, effectiveColors, emptyBrand, parsePalette, validateBrand, validateLogoFile, DEFAULT_COLORS } from '../brand/brandValidation';

describe('report design form', () => {
  it('accepts a complete design', () => {
    expect(validateBrand({ ...emptyBrand(), name: 'Example Corp', footerText: { de: 'Beispiel AG · vertraulich' } })).toEqual({});
  });

  it('names the field of each problem with the server limits', () => {
    const problems = validateBrand({
      ...emptyBrand(),
      name: ' ',
      colors: { primary: '#12345', accent: 'red', chartPalette: Array(13).fill('#112233') },
      confidentialityText: { en: 'x'.repeat(301) }
    });
    expect(problems).toEqual({
      name: 'nameRequired',
      'colors.primary': 'colorInvalid',
      'colors.accent': 'colorInvalid',
      'colors.chartPalette': 'paletteTooLong',
      'confidentialityText.en': 'textTooLong'
    });
    expect(validateBrand({ ...emptyBrand(), name: 'x'.repeat(81) }).name).toBe('nameTooLong');
    expect(validateBrand({ ...emptyBrand(), name: 'a', colors: { chartPalette: ['#112233', 'blue'] } })['colors.chartPalette']).toBe('colorInvalid');
  });

  it('takes PNG and SVG logos only, at most 1 MB and SVG at most 512 KB', () => {
    expect(validateLogoFile({ type: 'image/png', size: 900_000 })).toBeNull();
    expect(validateLogoFile({ type: 'image/svg+xml', size: 100_000 })).toBeNull();
    expect(validateLogoFile({ type: '', size: 10, name: 'logo.SVG' })).toBeNull();
    expect(validateLogoFile({ type: 'image/jpeg', size: 10 })).toBe('logoType');
    expect(validateLogoFile({ type: 'image/png', size: 1024 * 1024 + 1 })).toBe('logoTooLarge');
    expect(validateLogoFile({ type: 'image/svg+xml', size: 600_000 })).toBe('svgTooLarge');
  });

  it('is for administrators only', () => {
    expect(canManageBrands(['ADMIN'])).toBe(true);
    expect(canManageBrands(['ROLE_ADMIN', 'USER'])).toBe(true);
    expect(canManageBrands(['USER'])).toBe(false);
    expect(canManageBrands(undefined)).toBe(false);
  });

  it('fills missing colours with the Capisco standard and reads a typed palette', () => {
    expect(effectiveColors({ colors: { primary: '#1f3a5f' } })).toMatchObject({ primary: '#1f3a5f', text: DEFAULT_COLORS.text });
    expect(effectiveColors(null).primary).toBe(DEFAULT_COLORS.primary);
    expect(parsePalette('#1f3a5f, #c8102e;#2e8b57  #d4a017')).toEqual(['#1f3a5f', '#c8102e', '#2e8b57', '#d4a017']);
  });
});

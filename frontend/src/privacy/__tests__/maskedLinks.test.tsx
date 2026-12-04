/**
 * Never the real value, never a wrong one: a masked phone number or address does not become a
 * tel:/mailto: link - its visible digits plus the tag would dial a wrong number - and what can be copied is only
 * what the server sent, the masked form.
 */
import { externalHref } from '../../appbuilder/utils/externalHref';
import { isMaskedValue } from '../maskedValue';

describe('masked values and links', () => {
  it('recognises the server mask', () => {
    expect(isMaskedValue('+1 *** ** 00 #k3fa')).toBe(true);
    expect(isMaskedValue('j***@example.com #ab2c')).toBe(true);
    expect(isMaskedValue('+1 555 0100100')).toBe(false);
    expect(isMaskedValue(42)).toBe(false);
  });

  it('a masked value links nowhere; a real one still does', () => {
    expect(externalHref('tel:${value}', '+1 *** ** 00 #k3fa')).toBeNull();
    expect(externalHref('mailto:${value}', 'j***@example.com #ab2c')).toBeNull();
    expect(externalHref('https://crm.example/search?q=${value}', 'M. M. #q7rs')).toBeNull();
    expect(externalHref('tel:${value}', '+1 555 0100100')).toBe('tel:+15550100100');
  });
});

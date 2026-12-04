import { describe, it, expect, beforeAll } from 'vitest';
import { renderHook } from '@testing-library/react';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import useDynamicTranslation from '../hooks/useDynamicTranslation';

/**
 * Both brace spellings in a translated text must end up filled: i18next's {{name}} and the older {name} of many
 * componentProps.* texts, so a stored translation never reaches the user with the braces still in it.
 */
describe('translate() fills the placeholders of both spellings', () => {
  beforeAll(async () => {
    await i18next.use(initReactI18next).init({
      lng: 'fr',
      fallbackLng: 'en',
      ns: ['translation'],
      defaultNS: 'translation',
      interpolation: { escapeValue: false },
      resources: {
        fr: {
          translation: {
            'start.signedInAs': 'Connecté en tant que {name}',
            'pageCheck.green': '{{n}} en ordre',
            'props.image.url': 'URL ou espace réservé ${champ}'
          }
        }
      }
    });
  });

  const translate = () => renderHook(() => useDynamicTranslation()).result.current.translate;

  it('fills the older single-brace spelling of a stored text', () => {
    expect(translate()('start.signedInAs', 'Signed in as {name}', { name: 'admin' }))
      .toBe('Connecté en tant que admin');
  });

  it('fills i18next own double-brace spelling', () => {
    expect(translate()('pageCheck.green', '{{n}} ok', { n: 3 })).toBe('3 en ordre');
  });

  it('leaves braces alone when nobody passes a value for that name', () => {
    // A help text showing the reader what to type is not an interpolation -
    // replacing it would eat the very example it is there to give.
    expect(translate()('props.image.url', 'URL or ${field} placeholder', {}))
      .toBe('URL ou espace réservé ${champ}');
  });

  it('still fills the English default when the key is unknown', () => {
    expect(translate()('does.not.exist', 'Signed in as {name}', { name: 'admin' }))
      .toBe('Signed in as admin');
    expect(translate()('does.not.exist.either', '{{n}} ok', { n: 3 })).toBe('3 ok');
  });
});

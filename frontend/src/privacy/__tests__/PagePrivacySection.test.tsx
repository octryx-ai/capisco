/** The page's declarations land in the layout document (layout.privacy) - the place the server reads them from. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, o?: any) => (typeof o === 'string' ? o : o?.defaultValue ?? _k) })
}));

const { store } = vi.hoisted(() => ({ store: { document: {} as Record<string, unknown>, set: vi.fn() } }));
vi.mock('../../appbuilder/store', () => ({
  useAppBuilderStore: (pick: (s: any) => unknown) => pick({
    layoutDocument: store.document,
    setLayoutDocument: (d: Record<string, unknown>) => { store.document = d; store.set(d); }
  })
}));
vi.mock('../../appbuilder/components/props', () => ({
  PropSection: ({ children }: any) => <div>{children}</div>,
  PropField: ({ label, children }: any) => <label>{label}{children}</label>
}));

import { PagePrivacySection, privacyFieldsOf } from '../PagePrivacySection';

describe('PagePrivacySection', () => {
  it('adds a declaration to layout.privacy.fields and keeps the rest of the document', () => {
    store.document = { containers: [], settings: { title: 'x' } };
    render(<PagePrivacySection />);
    fireEvent.click(screen.getByTestId('page-privacy-add'));
    expect(store.set).toHaveBeenCalled();
    const doc = store.set.mock.calls[0][0];
    expect(doc.settings).toEqual({ title: 'x' });
    expect(privacyFieldsOf(doc)).toEqual([{ column: '', mask: 'FULL', reason: '' }]);
  });

  it('shows existing declarations, "not personal" included', () => {
    store.document = { privacy: { fields: [{ column: 'orders', mask: 'NONE', reason: 'a count' }] } };
    render(<PagePrivacySection />);
    expect(screen.getAllByTestId('page-privacy-field')).toHaveLength(1);
    expect((screen.getByDisplayValue('orders') as HTMLInputElement).value).toBe('orders');
  });
});

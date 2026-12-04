/** Verify that the notice appears only for the relevant tenant state and explains the corresponding reason. */
import React from 'react';
import { render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  // As i18next does: if the key is missing from the database, the English
  // default text from the call applies.
  useTranslation: () => ({ t: (_k: string, fallback?: string) => fallback ?? _k })
}));

let access: string | null = null;
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: access === undefined ? null : { username: 'p', tenantAccess: access } })
}));

import TenantNotice from '../TenantNotice';

const show = (value: string | null) => {
  access = value;
  return render(<TenantNotice />);
};

describe('TenantNotice', () => {
  it('tells a user without a tenant why they see nothing', () => {
    show('NO_TENANT_ASSIGNED');

    const notice = screen.getByTestId('tenant-notice');
    expect(notice.textContent).toContain('No tenant is assigned');
    expect(notice.textContent).toContain('administration');
  });

  it('names the other reason when the data id is missing', () => {
    show('NO_DATA_ID');

    const notice = screen.getByTestId('tenant-notice');
    expect(notice.textContent).toContain('no data ID');
    // Not the text of the other case - the two causes lead to
    // different next steps.
    expect(notice.textContent).not.toContain('No tenant is assigned');
  });

  it('stays out of the way in the normal case', () => {
    show('SUBTREE');
    expect(screen.queryByTestId('tenant-notice')).toBeNull();
  });

  it('stays out of the way for an ADMIN', () => {
    show('ALL');
    expect(screen.queryByTestId('tenant-notice')).toBeNull();
  });

  it('stays quiet as long as the state is unknown', () => {
    // An old session from storage, before /me has answered: better to say
    // nothing than to show a suspicion that is about to be disproved.
    show(null);
    expect(screen.queryByTestId('tenant-notice')).toBeNull();
  });

  it('announces itself as an alert to assistive technology', () => {
    show('NO_TENANT_ASSIGNED');
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

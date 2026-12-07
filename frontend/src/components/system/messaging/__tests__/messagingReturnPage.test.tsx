import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import MessagingReturnPage from '../MessagingReturnPage';

const { t, api } = vi.hoisted(() => ({
  t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  api: vi.fn()
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../useMessagingApi', () => ({ useMessagingApi: () => api }));
afterEach(cleanup);

it('hands the provider answer once to the section that started the flow', async () => {
  api.mockResolvedValue({ ok: true, message: 'Connected', details: [] });
  render(
    <MemoryRouter initialEntries={['/system/messaging/return/mail.oauth-connections?code=c1&state=s1']}>
      <Routes>
        <Route path="/system/messaging/return/:section" element={<MessagingReturnPage />} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByText('Connected')).toBeInTheDocument();
  await waitFor(() => expect(api).toHaveBeenCalledTimes(1));
  const [path, init] = api.mock.calls[0];
  expect(path).toBe('/module-sections/mail.oauth-connections/actions/return');
  expect(JSON.parse(init.body).input).toEqual({ code: 'c1', state: 's1' });
});

it('shows a refusal', async () => {
  api.mockRejectedValue(new Error('Unknown or used state'));
  render(
    <MemoryRouter initialEntries={['/system/messaging/return/mail.oauth-connections?state=old']}>
      <Routes>
        <Route path="/system/messaging/return/:section" element={<MessagingReturnPage />} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('Unknown or used state');
});

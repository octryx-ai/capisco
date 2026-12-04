import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
const fixture = vi.hoisted(() => ({ api: vi.fn(), refresh: vi.fn() }));
vi.mock('../api', () => ({ assistantApi: fixture.api }));
vi.mock('../AssistantState', () => ({ useAssistant: () => ({ refresh: fixture.refresh }) }));
vi.mock('../../appbuilder/utils/backend', () => ({ getBackendUrl: () => '', getAuthHeaders: () => ({}) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import Settings from '../AssistantAccessSettings';
import AssistantPage from '../AssistantPage';
const catalog = [
  { alias: 'default', label: 'Default model', region: 'Gateway' },
  { alias: 'fast', label: 'Fast model', region: 'Gateway' }
];
beforeEach(() => {
  fixture.api.mockReset();
  fixture.refresh.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => ({ ok: true, json: async () => (path.endsWith('users') ? [{ id: 7, username: 'alice' }] : [{ id: 8, name: 'editors' }]) }))
  );
});
afterEach(() => vi.unstubAllGlobals());
it('edits persistent grants independently of disabled inference and sends only fixed aliases', async () => {
  fixture.api.mockImplementation(async (p: string, method: string, body: any) =>
    method === 'PUT' ? { ...body, revision: 1 } : { configuration: { revision: 0, rules: [], userDefault: 'default', adminDefault: 'fast' }, catalog }
  );
  render(<Settings />);
  await screen.findByLabelText('assistant.userDefault');
  fireEvent.click(screen.getByText('assistant.addRule'));
  fireEvent.change(screen.getByLabelText('assistant.chooseSubject 1'), { target: { value: '7' } });
  fireEvent.click(screen.getByLabelText('fast 1'));
  fireEvent.click(screen.getByText('assistant.savePermissions'));
  await screen.findByRole('status');
  expect(fixture.api).toHaveBeenCalledWith(
    '/admin/policy',
    'PUT',
    expect.objectContaining({ revision: 0, rules: [{ subjectType: 'USER', subjectId: 7, effect: 'ALLOW', models: ['default', 'fast'] }] })
  );
  expect(fixture.refresh).toHaveBeenCalledOnce();
});
it('saves a deny without model grants and preserves edits on conflicts', async () => {
  fixture.api.mockImplementation(async (p: string, method: string) => {
    if (method === 'PUT') throw new Error('assistant.policyConflict');
    return {
      configuration: {
        revision: 4,
        rules: [{ subjectType: 'USER', subjectId: 7, effect: 'ALLOW', models: ['default'] }],
        userDefault: 'default',
        adminDefault: 'fast'
      },
      catalog
    };
  });
  render(<Settings />);
  await screen.findByLabelText('assistant.chooseSubject 1');
  fireEvent.change(screen.getByLabelText('assistant.grant / assistant.deny 1'), { target: { value: 'DENY' } });
  expect(screen.queryByLabelText('default 1')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('assistant.savePermissions'));
  expect(await screen.findByRole('alert')).toHaveTextContent('assistant.policyConflict');
  expect(screen.getByLabelText('assistant.grant / assistant.deny 1')).toHaveValue('DENY');
  expect(fixture.api).toHaveBeenLastCalledWith(
    '/admin/policy',
    'PUT',
    expect.objectContaining({ revision: 4, rules: [{ subjectType: 'USER', subjectId: 7, effect: 'DENY', models: [] }] })
  );
});
it('blocks the direct assistant route when capabilities are not granted', () => {
  render(<AssistantPage />);
  expect(screen.getByRole('status')).toHaveTextContent('assistant.loading');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

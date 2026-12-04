/**
 * The staging page lists what installed modules still need from this
 * environment under the module's own name, with the module's own link - not
 * the raw kind, and not the service connections.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { moduleName, moduleOf, safeLink, isModuleEntry } from '../stagingModules';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn(() => Promise.resolve(true)) }));
const TEXTS = { 'app.job-scheduler.name': 'Job planning' };
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (k, o) => String(TEXTS[k] ?? o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? '')),
  }),
}));

import StagingPage from '../StagingPage';

const MODULES = [{ id: 'job-scheduler', name: 'Job Scheduling', startPath: '/job-scheduler' }];
const ENTRY = { kind: 'modules/job-scheduler', module: 'job-scheduler', what: 'environment-value', id: 's-1/Updates/events/with.path',
  name: 'updater / Updates / events', missing: ['with.path'], link: '/job-scheduler/servers/s-1?show=environment' };
const CONNECTION = { kind: 'service-connections', id: 4, name: 'crm-workbench', missing: ['baseUrl', 'secret'] };
const t = (k, o) => String(TEXTS[k] ?? o?.defaultValue ?? k);

test('a module entry is named by its module and keeps only links into this application', () => {
  expect(isModuleEntry(ENTRY)).toBe(true);
  expect(isModuleEntry(CONNECTION)).toBe(false);
  expect(moduleOf(ENTRY, MODULES).id).toBe('job-scheduler');
  expect(moduleOf({ ...ENTRY, module: 'other-folder' }, MODULES).id).toBe('job-scheduler');
  expect(moduleName(ENTRY, MODULES, t)).toBe('Job planning');
  expect(moduleName({ ...ENTRY, module: 'unknown' , link: null }, [], (k, o) => o.defaultValue)).toBe('unknown');
  expect(safeLink(ENTRY.link)).toBe(ENTRY.link);
  expect(safeLink('//elsewhere.example/x')).toBeNull();
  expect(safeLink('javascript:alert(1)')).toBeNull();
  expect(safeLink('https://elsewhere.example/')).toBeNull();
  expect(safeLink('/\\elsewhere')).toBeNull();
});

test('the page shows module values in their own box with the module name and the entry’s link', async () => {
  global.fetch = vi.fn(async (url) => {
    const path = String(url);
    const json = path.endsWith('/api/staging/needs-attention')
      ? { variables: [], connections: [CONNECTION, ENTRY], modules: [ENTRY], mappingLists: [], total: 2 }
      : path.endsWith('/api/modules') ? MODULES
        : path.endsWith('/api/staging/targets') ? [] : {};
    return { ok: true, status: 200, json: async () => json, text: async () => JSON.stringify(json) };
  });
  render(<StagingPage />);
  const box = await screen.findByTestId('staging-module-values');
  expect(within(box).getByText('Job planning')).toBeInTheDocument();
  expect(within(box).queryByText('modules/job-scheduler')).toBeNull();
  expect(within(box).getByText('updater / Updates / events')).toBeInTheDocument();
  expect(within(box).getByRole('link', { name: /Fill in/ })).toHaveAttribute('href', '/job-scheduler/servers/s-1?show=environment');
  // The connection stays with the connections, with its own link; the module entry is not listed there twice.
  const connections = screen.getByText('1 connection(s) cannot be used yet').closest('div').parentElement;
  expect(within(connections).getByText('crm-workbench')).toBeInTheDocument();
  expect(within(connections).queryByText('updater / Updates / events')).toBeNull();
  expect(within(connections).getByRole('link', { name: /Fill in/ })).toHaveAttribute('href', '/service-connections');
});

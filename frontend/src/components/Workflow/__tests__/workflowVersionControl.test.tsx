import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
const translation = vi.hoisted(() => ({ translate: (_k: string, fallback: string) => fallback }));
vi.mock('../../../hooks/useDynamicTranslation', () => ({ default: () => translation }));
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../../../services/WorkflowService', () => ({
  default: class { getWorkflowVersions() { return Promise.reject(new Error('down')); } }
}));

import WorkflowVersionControl from '../WorkflowVersionControl';

afterEach(cleanup);

// The version list never invents versions when the server fails.
it('shows an error instead of made-up versions when loading fails', async () => {
  render(<WorkflowVersionControl workflowId={7} currentVersion={3} draftVersion={null} onClose={() => {}} onVersionSelect={() => {}} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load workflow versions.');
  expect(screen.queryByText(/Current User/)).toBeNull();
  expect(screen.queryByText(/Version 3 changes/)).toBeNull();
});

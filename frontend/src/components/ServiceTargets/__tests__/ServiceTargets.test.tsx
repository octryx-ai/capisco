import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const http = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));

import { ObjectTargetsPanel } from '../ObjectTargetsPanel';
import ServiceTargetPoliciesSection from '../ServiceTargetPoliciesSection';
import { duration, serviceTargetsApi } from '../serviceTargetsApi';

const clock = (patch: Record<string, unknown>) => ({ target: 'response', label: 'First response', policy: 'Standard', policyVersion: 2,
  state: 'RUNNING', breached: false, warned: false, minutes: 60, remainingMinutes: 25, dueAt: '2026-12-08T03:00:00Z', ...patch });

beforeEach(() => {
  http.get.mockReset();
  http.put.mockReset();
});

describe('Service targets', () => {
  it('shows each clock by state: breached, paused with its reason, met late', async () => {
    http.get.mockResolvedValue({ data: { clocks: [
      clock({ breached: true, remainingMinutes: -15 }),
      clock({ target: 'resolution', label: 'Resolution', state: 'PAUSED', remainingMinutes: 400, pausedReason: 'Waiting for customer' }),
      clock({ target: 'update', label: 'Update', state: 'MET', breached: true, metAt: '2026-12-08T04:00:00Z' }),
      clock({ target: 'callback', label: 'Callback', breached: true, remainingMinutes: 0, breachedAt: '2026-12-08T03:00:00Z' })
    ], history: [{ target: 'response', kind: 'BREACHED', at: '2026-12-08T03:00:00Z', actor: 'system' }] } });
    render(<ObjectTargetsPanel api={serviceTargetsApi('', {})} workspace="desk" type="ticket" id="T-7" />);
    expect((await screen.findAllByText('Breached')).length).toBe(2);
    expect(screen.getByText('15 min overdue')).toBeTruthy();
    expect(screen.getByText(/6 h 40 min left · Waiting for customer/)).toBeTruthy();
    expect(screen.getByText('Met late')).toBeTruthy();
    expect(screen.getByText(/^overdue since/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /History/ }));
    expect(screen.getByText(/breached/)).toBeTruthy();
    expect(http.get.mock.calls[0][0]).toBe('/api/ontology/runtime/objects/ticket/T-7/targets');
  });

  it('saves a new policy version with its note and shows the refusal of the server', async () => {
    http.get.mockImplementation((url: string) => Promise.resolve({ data: url.includes('business-calendars')
      ? [{ id: 1, name: 'Bangkok office', active: true }] : [] }));
    http.put.mockRejectedValueOnce({ response: { data: { error: "Target key 'R!' is invalid or used twice." } } });
    render(<ServiceTargetPoliciesSection workspaceKey="desk" />);
    fireEvent.click(await screen.findByRole('button', { name: /New policy/ }));
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Standard' } });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Bangkok office' })).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Counts in'), { target: { value: 'Bangkok office' } });
    fireEvent.change(screen.getByLabelText('What changed (kept with the version)'), { target: { value: 'first' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as new version' }));
    await waitFor(() => expect(http.put).toHaveBeenCalled());
    expect(http.put.mock.calls[0][0]).toBe('/api/service-targets/policies/Standard');
    expect(http.put.mock.calls[0][1].definition.calendar).toBe('Bangkok office');
    expect(http.put.mock.calls[0][1].definition.targets.map((x: any) => x.key)).toEqual(['response', 'resolution']);
    expect(http.put.mock.calls[0][1].note).toBe('first');
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('writes working minutes as hours and minutes', () => {
    expect(duration(45)).toBe('45 min');
    expect(duration(480)).toBe('8 h');
    expect(duration(-95)).toBe('1 h 35 min');
  });
});

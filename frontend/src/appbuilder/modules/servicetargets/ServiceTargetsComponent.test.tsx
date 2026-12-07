import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('axios', () => ({ default: http }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('../../../hooks/useWorkspaces', () => ({ default: () => ({ active: { key: 'desk' } }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o: any = {}) => String(o.defaultValue ?? _k) }) }));

import { ServiceTargetsComponent } from './ServiceTargetsComponent';

beforeEach(() => {
  http.get.mockReset();
  http.get.mockResolvedValue({ data: { clocks: [{ target: 'response', label: 'First response', policy: 'P2', policyVersion: 1,
    state: 'RUNNING', breached: false, warned: false, minutes: 60, remainingMinutes: 30, dueAt: '2026-12-08T03:00:00Z' }], history: [] } });
  (window as any).appBuilderPageParams = { ticket_id: 'INC-7' };
});

describe('Service targets widget', () => {
  it('resolves ${param.x} from the page and shows the configured title', async () => {
    const component: any = { id: 't', type: 'servicetargets', content: 'Ticket targets',
      properties: { objectType: 'ticket', objectId: '${param.ticket_id}' } };
    render(<ServiceTargetsComponent component={component} editMode={false} {...({} as any)} />);
    expect(await screen.findByText('Ticket targets')).toBeTruthy();
    await waitFor(() => expect(http.get).toHaveBeenCalled());
    expect(http.get.mock.calls[0][0]).toBe('/api/ontology/runtime/objects/ticket/INC-7/targets');
  });

  it('renders nothing while the page parameter is missing', () => {
    (window as any).appBuilderPageParams = {};
    const component: any = { id: 't', type: 'servicetargets', properties: { objectType: 'ticket', objectId: '${param.ticket_id}' } };
    const { container } = render(<ServiceTargetsComponent component={component} editMode={false} {...({} as any)} />);
    expect(container.innerHTML).toBe('');
    expect(http.get).not.toHaveBeenCalled();
  });
});

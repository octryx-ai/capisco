import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GenerateDashboardModal } from '../GenerateDashboardModal';
import {
  ComposeLayoutFn,
  GenerateApiError,
  GenerateProposeResponse,
} from '../../../services/generateDashboardService';

const READY_PLAN_PROPOSAL: GenerateProposeResponse = {
  proposalId: 'prop-123',
  status: 'ready',
  baseVersion: 7,
  title: 'Open tickets',
  decisions: [
    {
      id: 'dataset',
      label: 'Dataset',
      choice: 'alerts_daily',
      confidence: 0.97,
      alternatives: [{ choice: 'alerts_raw', confidence: 0.02 }],
    },
    {
      id: 'w1.widget',
      label: "Chart for 'open tickets per day'",
      choice: 'chart:line',
      confidence: 0.84,
      reason: 'Time column created_at with one numeric measure',
    },
  ],
  questions: [],
  plan: {
    arrangement: 'kpi-strip+grid',
    tiles: [
      {
        id: 'w1',
        widget: 'stat',
        label: 'Open tickets',
        query: {
          name: 'gen_open_alerts',
          datasetId: 'alerts',
          kind: 'sql',
          sql: 'SELECT count(*) AS value FROM alerts',
        },
        fields: { valueField: 'value' },
      },
    ],
  },
  timings: { decideMs: 140, composeMs: 4, checkMs: 31 },
};

const COMPOSED_OK: ComposeLayoutFn = () => ({
  layout: {
    settings: { title: 'Open tickets' },
    queries: [{ name: 'gen_open_alerts', datasetId: 'alerts', sql: 'SELECT 1' }],
    containers: [
      {
        id: 'c-new-1',
        type: 'container',
        layout: 'columns',
        layoutType: 'columns',
        columnCount: 2,
        disclosureTitle: 'Overview',
        components: [
          {
            id: 'w1',
            type: 'stat',
            properties: { title: 'Open tickets', value: '42' },
          },
        ],
      },
    ],
  },
  added: [{ componentId: 'w1', type: 'stat', label: 'Open tickets', containerId: 'c-new-1' }],
  checks: [],
});

describe('GenerateDashboardModal (v2 contract)', () => {
  it('composes plan via composeFn, highlights confidence < 0.9, and applies into Studio on existing page', async () => {
    const proposeFn = vi.fn().mockResolvedValue(READY_PLAN_PROPOSAL);
    const composeFn = vi.fn(COMPOSED_OK);
    const onAccepted = vi.fn();
    const onClose = vi.fn();

    render(
      <GenerateDashboardModal
        open
        pageId={12}
        containerId="c-3"
        currentBaseVersion={7}
        onClose={onClose}
        onAccepted={onAccepted}
        proposeFn={proposeFn}
        composeFn={composeFn}
        acceptFn={vi.fn()}
      />
    );

    const textarea = screen.getByLabelText('Dashboard description');
    fireEvent.change(textarea, { target: { value: 'Open tickets per day' } });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));

    await waitFor(() => {
      expect(proposeFn).toHaveBeenCalledWith(
        expect.objectContaining({ prompt: 'Open tickets per day', pageId: 12, containerId: 'c-3' }),
        expect.any(Object)
      );
      expect(composeFn).toHaveBeenCalledWith(READY_PLAN_PROPOSAL.plan, null);
    });

    const highPill = await screen.findByText('97%');
    const lowPill = screen.getByText('84%');
    expect(highPill.getAttribute('data-low')).toBeNull();
    expect(lowPill.getAttribute('data-low')).toBe('true');

    expect(screen.getByTestId('generate-layout-preview')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Apply$/i }));
    await waitFor(() => {
      expect(onAccepted).toHaveBeenCalledWith(
        expect.objectContaining({ pageId: 12, title: 'Open tickets' }),
        READY_PLAN_PROPOSAL
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('calls POST /generate/accept with { proposalId, layout, name } when creating a new page', async () => {
    const proposeFn = vi.fn().mockResolvedValue({ ...READY_PLAN_PROPOSAL, baseVersion: null });
    const acceptFn = vi.fn().mockResolvedValue({ pageId: 99, version: 1 });
    const onAccepted = vi.fn();

    render(
      <GenerateDashboardModal
        open
        onClose={vi.fn()}
        onAccepted={onAccepted}
        proposeFn={proposeFn}
        composeFn={COMPOSED_OK}
        acceptFn={acceptFn}
      />
    );

    fireEvent.change(screen.getByLabelText('Dashboard description'), {
      target: { value: 'Open tickets per day' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));
    await screen.findByTestId('generate-layout-preview');

    fireEvent.click(screen.getByRole('button', { name: /^Apply$/i }));
    await waitFor(() => {
      expect(acceptFn).toHaveBeenCalledWith(
        expect.objectContaining({
          proposalId: 'prop-123',
          name: 'Open tickets',
          layout: expect.objectContaining({ containers: expect.any(Array) }),
        })
      );
      expect(onAccepted).toHaveBeenCalledWith(
        expect.objectContaining({ pageId: 99, version: 1 }),
        expect.any(Object)
      );
    });
  });

  it('handles needsAnswers by sending selected option in answers on re-propose', async () => {
    const needsAnswers: GenerateProposeResponse = {
      ...READY_PLAN_PROPOSAL,
      status: 'needsAnswers',
      questions: [
        {
          id: 'q-metric-1',
          text: 'Which amount do you mean?',
          options: [
            { value: 'amount', label: 'amount' },
            { value: 'amount_total', label: 'amount_total' },
          ],
        },
      ],
    };
    const proposeFn = vi
      .fn()
      .mockResolvedValueOnce(needsAnswers)
      .mockResolvedValueOnce(READY_PLAN_PROPOSAL);

    render(
      <GenerateDashboardModal
        open
        onClose={vi.fn()}
        onAccepted={vi.fn()}
        proposeFn={proposeFn}
        composeFn={COMPOSED_OK}
        acceptFn={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Dashboard description'), {
      target: { value: 'Top customers by amount' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));

    await screen.findByText('Which amount do you mean?');
    fireEvent.click(screen.getByRole('button', { name: 'amount_total' }));
    fireEvent.click(screen.getByRole('button', { name: /Update proposal/i }));

    await waitFor(() => {
      expect(proposeFn).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prompt: 'Top customers by amount',
          answers: { 'q-metric-1': 'amount_total' },
        }),
        expect.any(Object)
      );
    });
  });

  it('blocks Apply when composeFn returns error checks', async () => {
    const composeWithError: ComposeLayoutFn = (plan, cur) => ({
      ...COMPOSED_OK(plan, cur),
      checks: [{ severity: 'error', text: 'pageCheck.static.fieldNotInQuery' }],
    });
    const proposeFn = vi.fn().mockResolvedValue(READY_PLAN_PROPOSAL);

    render(
      <GenerateDashboardModal
        open
        onClose={vi.fn()}
        onAccepted={vi.fn()}
        proposeFn={proposeFn}
        composeFn={composeWithError}
        acceptFn={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('Dashboard description'), {
      target: { value: 'Broken field dashboard' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));

    await screen.findByText(/Resolve the layout check errors before applying/i);
    expect((screen.getByRole('button', { name: /^Apply$/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('blocks Apply with stale banner when draft version changed or server returns 409', async () => {
    const proposeFn = vi.fn().mockResolvedValue(READY_PLAN_PROPOSAL);
    const acceptFn = vi.fn().mockRejectedValue(new GenerateApiError(409, 'generate.stale'));

    render(
      <GenerateDashboardModal
        open
        onClose={vi.fn()}
        onAccepted={vi.fn()}
        proposeFn={proposeFn}
        composeFn={COMPOSED_OK}
        acceptFn={acceptFn}
      />
    );

    fireEvent.change(screen.getByLabelText('Dashboard description'), {
      target: { value: 'Open tickets per day' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));
    await screen.findByTestId('generate-layout-preview');

    fireEvent.click(screen.getByRole('button', { name: /^Apply$/i }));
    await screen.findByText(/page draft changed/i);
    expect((screen.getByRole('button', { name: /^Apply$/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables Apply on unsupported proposal and closes cleanly on Discard', async () => {
    const unsupported: GenerateProposeResponse = {
      proposalId: 'prop-none',
      status: 'unsupported',
      baseVersion: null,
      decisions: [],
      questions: [{ id: 'info', text: 'No matching dataset available for this request.' }],
      plan: null,
    };
    const proposeFn = vi.fn().mockResolvedValue(unsupported);
    const acceptFn = vi.fn();
    const onClose = vi.fn();

    render(
      <GenerateDashboardModal
        open
        onClose={onClose}
        onAccepted={vi.fn()}
        proposeFn={proposeFn}
        composeFn={COMPOSED_OK}
        acceptFn={acceptFn}
      />
    );

    fireEvent.change(screen.getByLabelText('Dashboard description'), {
      target: { value: 'Play chess' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Propose/i }));
    await screen.findByText('No matching dataset available for this request.');

    expect((screen.getByRole('button', { name: /^Apply$/i }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /^Discard$/i }));
    expect(onClose).toHaveBeenCalled();
    expect(acceptFn).not.toHaveBeenCalled();
  });
});

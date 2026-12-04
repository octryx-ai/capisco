/**
 * The advice panel speaks for the engine it read: a ClickHouse plan comes as
 * text with its engine named, and no "measure it" button where no measured
 * plan exists.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => vi.fn() }));

import { AdvicePanel } from '../QueryMonitor';

const t = (k, o = {}) => String(o.defaultValue ?? k);
const panel = (advice) => render(
  <AdvicePanel advice={{ ok: true, ...advice }} onMeasure={vi.fn()} onAdopt={vi.fn()} onClose={vi.fn()} t={t} />);

describe('AdvicePanel', () => {
  it('shows a ClickHouse plan as text with the engine badge and no measure button', () => {
    panel({
      engine: 'ClickHouse', measurable: false, analysed: false, advice: [],
      message: 'The sorting key narrows this read.',
      planText: ['Expression ((Projection + Before ORDER BY))', '  ReadFromMergeTree (db.event)'],
    });
    expect(screen.getByTestId('qm-advice-engine')).toHaveTextContent('ClickHouse');
    expect(screen.getByTestId('qm-plan-text').textContent)
      .toBe('Expression ((Projection + Before ORDER BY))\n  ReadFromMergeTree (db.event)');
    // Nothing to recommend: the plan itself is open.
    expect(screen.getByTestId('qm-plan-text').closest('details')).toHaveAttribute('open');
    expect(screen.queryByRole('button', { name: /Measure it/ })).toBeNull();
  });

  it('keeps the plan folded behind the advice when there is advice', () => {
    panel({
      engine: 'ClickHouse', measurable: false, analysed: false, message: '1 thing about the statement.',
      advice: [{ kind: 'QUERY', confidence: 'CERTAIN', title: 'Reads the whole table', where: 'the statement',
        finding: 'All 1100 granules', why: 'w', action: 'a', node: 'ReadFromMergeTree (db.event)', evidence: {} }],
      planText: ['ReadFromMergeTree (db.event)'],
    });
    expect(screen.getByText('Reads the whole table')).toBeInTheDocument();
    expect(screen.getByTestId('qm-plan-text').closest('details')).not.toHaveAttribute('open');
  });

  it('offers the measured run on PostgreSQL and shows no plan text block', () => {
    panel({ engine: 'PostgreSQL', measurable: true, analysed: false, advice: [], message: 'Nothing stands out.' });
    expect(screen.getByTestId('qm-advice-engine')).toHaveTextContent('PostgreSQL');
    expect(screen.getByRole('button', { name: /Measure it/ })).toBeInTheDocument();
    expect(screen.queryByTestId('qm-plan-text')).toBeNull();
  });

  it('keeps the measure button when an older backend sends no engine', () => {
    panel({ analysed: false, advice: [], message: 'Nothing stands out.' });
    expect(screen.queryByTestId('qm-advice-engine')).toBeNull();
    expect(screen.getByRole('button', { name: /Measure it/ })).toBeInTheDocument();
  });
});

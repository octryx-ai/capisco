import React from 'react';
import { render, screen } from '@testing-library/react';
import { WorkflowResultDialog } from '../components/WorkflowResultDialog';
import { responseFields, responseMessage } from '../components/workflowResponseView';

/** The grid's result dialog shows what the workflow's response node answered and counts writes to other systems. */
const result = (extra: Record<string, unknown>) => ({
  success: true,
  message: 'Order O-1 created',
  workflow: 'Place order',
  ...extra
});

it('lists the response fields and the connector writes instead of "0 record(s) changed"', () => {
  render(
    <WorkflowResultDialog
      onClose={() => undefined}
      result={result({
        response: { message: 'Order O-1 created', orderId: 'O-1', amount: 120.5, nested: { a: 1 }, _internal: 'x' },
        stats: { changed: 0, writes: 0, connectorWrites: 1 }
      })}
    />
  );
  const fields = screen.getByTestId('workflow-response');
  expect(fields.textContent).toContain('orderIdO-1');
  expect(fields.textContent).toContain('amount120.5');
  expect(fields.textContent).not.toContain('_internal');
  expect(screen.getByText('write(s) to connected systems')).toBeTruthy();
  expect(screen.queryByText('record(s) changed')).toBeNull();
});

it('takes the sentence from a text answer or its message field', () => {
  expect(responseMessage('Done.')).toBe('Done.');
  expect(responseMessage({ message: 'Created T-1', key: 'T-1' })).toBe('Created T-1');
  expect(responseMessage([1, 2])).toBe('');
  expect(responseFields({ message: 'Created T-1', key: 'T-1' })).toEqual([['key', 'T-1']]);
});

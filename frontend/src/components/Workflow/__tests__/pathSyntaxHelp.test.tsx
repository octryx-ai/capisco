/**
 * Placeholders and summary fields read a list position as .0. while conditions are JavaScript and need [0]; the
 * editor did not say so. The condition and approval panels now name both forms and the ${path|text} default.
 */
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import ConditionalNodePanel from '../editor/inspector/ConditionalNodePanel';
import ApprovalNodePanel from '../editor/inspector/ApprovalNodePanel';

afterEach(cleanup);

const ctxFor = (selectedNode: object) =>
  new Proxy({ selectedNode, availableRoles: [], roleSearch: '', roleDropdownOpen: false }, {
    get: (target: Record<string, unknown>, key: string) => (key in target ? target[key] : vi.fn())
  });

it('the condition help shows the JavaScript and the placeholder form of a list position', () => {
  render(<ConditionalNodePanel ctx={ctxFor({ id: 'c', type: 'conditional', data: { configuration: { branches: [] } } })} />);
  expect(screen.getByText('load_order.data[0].status === "open"')).toBeTruthy();
  expect(screen.getByText('${load_order.data.0.status} === "open"')).toBeTruthy();
  expect(screen.getByTestId('condition-path-note').textContent).toContain('a list position is written [0]');
});

it('the approval help names the list position and the default text', () => {
  render(<ApprovalNodePanel ctx={ctxFor({ id: 'a', type: 'approval', data: { configuration: {} } })} />);
  expect(document.body.textContent).toContain('${load_order.data.0.id}');
  expect(document.body.textContent).toContain('${path|-}');
});

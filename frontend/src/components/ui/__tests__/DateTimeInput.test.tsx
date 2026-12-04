import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DateTimeInput } from '../DateTimeInput';

afterEach(cleanup);
it.each([
  ['date', 'date', '2026-10-14'],
  ['datetime', 'datetime-local', '2026-10-14T06:00:13.025'],
  ['time', 'time', '06:00:13.025'],
  ['month', 'month', '2026-10']
])('shared %s selection preserves its caller-supplied native digits', (mode, type, value) => {
  render(<DateTimeInput mode={mode} aria-label="Selection" value={value} onChange={() => {}} />);
  const input = screen.getByLabelText('Selection');
  expect(input).toHaveAttribute('type', type);
  expect(input).toHaveValue(value);
  expect(input).toHaveClass('input');
  expect(input).not.toHaveAttribute('style');
});
it('forwards native bounds, precision, disabled/readOnly/required and all field accessibility props', () => {
  const blur = vi.fn();
  render(
    <DateTimeInput
      mode="datetime"
      aria-label="UTC selection"
      aria-describedby="selection-hint"
      aria-invalid={true}
      aria-required={true}
      id="selection"
      min="2026-10-14T06:00:00.026"
      max="2026-10-14T06:00:00.074"
      step="0.001"
      required
      readOnly
      disabled
      invalid
      onBlur={blur}
    />
  );
  const input = screen.getByLabelText('UTC selection');
  expect(input).toHaveAttribute('id', 'selection');
  expect(input).toHaveAttribute('min', '2026-10-14T06:00:00.026');
  expect(input).toHaveAttribute('max', '2026-10-14T06:00:00.074');
  expect(input).toHaveAttribute('step', '0.001');
  expect(input).toHaveAttribute('readonly');
  expect(input).toBeRequired();
  expect(input).toBeDisabled();
  expect(input).toHaveAttribute('aria-describedby', 'selection-hint');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAttribute('aria-required', 'true');
  expect(input).toHaveClass('input-invalid');
  fireEvent.blur(input);
  expect(blur).toHaveBeenCalledTimes(1);
});
it('selection is pure presentation and emits only the caller callback, without Builder inputs or global events', () => {
  const state = window as any;
  const previousInputs = state.appBuilderInputs;
  const previousActionInputs = state.appBuilderActionInputs;
  const inputs = { sentinel: 'untouched' };
  const actionInputs = { sentinel: 'untouched' };
  state.appBuilderInputs = inputs;
  state.appBuilderActionInputs = actionInputs;
  const event = vi.fn();
  const change = vi.fn();
  document.addEventListener('appbuilder-input-changed', event);
  try {
    const rendered = render(<DateTimeInput mode="datetime" aria-label="Selection" value="" onChange={change} />);
    expect(screen.getByLabelText('Selection')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Selection'), { target: { value: '2026-10-14T06:00:13.025' } });
    expect(change).toHaveBeenCalledTimes(1);
    expect(event).not.toHaveBeenCalled();
    expect(state.appBuilderInputs).toBe(inputs);
    expect(state.appBuilderActionInputs).toBe(actionInputs);
    rendered.rerender(<DateTimeInput mode="month" aria-label="Selection" value="" onChange={change} />);
    expect(screen.getByLabelText('Selection')).toHaveValue('');
    expect(event).not.toHaveBeenCalled();
  } finally {
    document.removeEventListener('appbuilder-input-changed', event);
    state.appBuilderInputs = previousInputs;
    state.appBuilderActionInputs = previousActionInputs;
  }
});
it('omitted and unsupported modes preserve the widget date fallback without inventing a value', () => {
  const rendered = render(<DateTimeInput aria-label="Selection" />);
  expect(screen.getByLabelText('Selection')).toHaveAttribute('type', 'date');
  expect(screen.getByLabelText('Selection')).toHaveValue('');
  rendered.rerender(<DateTimeInput mode="unknown-mode" aria-label="Selection" />);
  expect(screen.getByLabelText('Selection')).toHaveAttribute('type', 'date');
  expect(screen.getByLabelText('Selection')).toHaveValue('');
});

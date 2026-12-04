import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CxDialog } from '../CxDialog';

const open = (size: string, onClose: () => void, extra: Record<string, unknown> = {}) =>
  render(
    <div>
      <button type="button">outside</button>
      <CxDialog title="Edit" size={size} onClose={onClose} {...extra}>
        <input aria-label="name" />
      </CxDialog>
    </div>,
  );

describe('CxDialog', () => {
  it('keeps an editor (xl) open when the user clicks beside it', () => {
    const onClose = vi.fn();
    open('xl', onClose);
    const outside = document.body;
    fireEvent.pointerDown(outside);
    fireEvent.mouseDown(outside);
    fireEvent.mouseUp(outside);
    fireEvent.click(outside);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('still closes an editor with the close icon', () => {
    const onClose = vi.fn();
    open('xl', onClose);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('still closes an editor with Escape', () => {
    const onClose = vi.fn();
    open('lg', onClose);
    fireEvent.pointerDown(screen.getByLabelText('name'));
    fireEvent.keyDown(screen.getByLabelText('name'), { key: 'Escape', code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

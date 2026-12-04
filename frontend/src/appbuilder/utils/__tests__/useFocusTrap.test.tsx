import React, { useRef, useState } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useFocusTrap } from '../useFocusTrap';

const Dialog = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);
  return (
    <div ref={ref} role="dialog" tabIndex={-1}>
      <button type="button">first</button>
      <button type="button" onClick={onClose}>last</button>
    </div>
  );
};

const Host = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>opener</button>
      {open && <Dialog onClose={() => setOpen(false)} />}
    </>
  );
};

const flushFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

it('moves focus in, keeps Tab inside and returns focus to the opener', async () => {
  render(<Host />);
  const opener = screen.getByRole('button', { name: 'opener' });
  opener.focus();
  fireEvent.click(opener);
  await flushFrame();
  const first = screen.getByRole('button', { name: 'first' });
  const last = screen.getByRole('button', { name: 'last' });
  expect(document.activeElement).toBe(first);

  last.focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);

  fireEvent.click(last);
  expect(document.activeElement).toBe(opener);
});

import React, { Fragment, useCallback } from 'react';
import { Dialog as HDialog, DialogPanel, Transition, TransitionChild } from '@headlessui/react';

/**
 * The behaviour of a dialog around content that already exists (overlay, panel, focus trap, Escape
 * and overlay click, aria-modal, focus return), whereas Dialog also owns title and close button.
 * labelledBy names it from the content's own heading, fullBleed serves the maximisable script editor,
 * and role="alertdialog" makes a screen reader read an interrupting question out.
 */
export const DialogShell = ({
  open = true, onClose, children, width = '32rem', labelledBy = undefined, role = undefined,
  fullBleed = false,
}) => {
  /*
   * Headless UI overwrites a passed aria-labelledby, so the id is written onto the role-carrying
   * element (found from the panel upwards) after it exists. React leaves attributes it never set alone,
   * so it survives re-renders.
   */
  const name = useCallback((panel) => {
    const el = panel && panel.closest('[aria-modal="true"]');
    if (!el) return;
    if (labelledBy) el.setAttribute('aria-labelledby', labelledBy);
    else el.removeAttribute('aria-labelledby');
  }, [labelledBy]);

  return (
  <Transition show={!!open} as={Fragment}>
    <HDialog onClose={onClose || (() => {})} className="relative z-50" role={role}>
      <TransitionChild as={Fragment}
        enter="ease-out duration-150" enterFrom="opacity-0" enterTo="opacity-100"
        leave="ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
        <div className="fixed inset-0" aria-hidden="true" style={{ background: 'rgba(16,24,40,.45)' }} />
      </TransitionChild>
      <div className={`fixed inset-0 flex items-center justify-center ${fullBleed ? '' : 'p-4'}`}>
        <TransitionChild as={Fragment}
          enter="ease-out duration-150" enterFrom="opacity-0 scale-[.98]" enterTo="opacity-100 scale-100"
          leave="ease-in duration-100" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-[.98]">
          <DialogPanel
            ref={name}
            className="w-full overflow-y-auto"
            style={{
              maxWidth: fullBleed ? 'none' : width,
              height: fullBleed ? '100vh' : undefined,
              maxHeight: fullBleed ? 'none' : '88vh',
              borderRadius: fullBleed ? 0 : 'var(--apb-radius)',
              background: 'var(--apb-surface)',
              border: '1px solid var(--apb-border)',
              boxShadow: 'var(--apb-shadow-float)',
            }}
          >
            {children}
          </DialogPanel>
        </TransitionChild>
      </div>
    </HDialog>
  </Transition>
  );
};

export default DialogShell;

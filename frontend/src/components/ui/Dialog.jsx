import React, { Fragment } from 'react';
import {
  Dialog as HDialog, DialogPanel, DialogTitle, Transition, TransitionChild,
} from '@headlessui/react';
import { X } from 'lucide-react';

/**
 * A dialog that closes on Escape: Headless UI traps focus, closes on Escape or an overlay click,
 * wires aria-modal and the title label, and returns focus afterwards. It is the one surface that
 * floats, so it is the one that gets a shadow.
 */
export const Dialog = ({ open, onClose, title, description = undefined, children, footer = undefined, width = '44rem' }) => (
  <Transition show={open} as={Fragment}>
    <HDialog onClose={onClose} className="relative z-50">
      <TransitionChild as={Fragment}
        enter="ease-out duration-150" enterFrom="opacity-0" enterTo="opacity-100"
        leave="ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
        <div className="fixed inset-0" aria-hidden="true"
             style={{ background: 'rgba(16,24,40,.45)' }} />
      </TransitionChild>

      <div className="fixed inset-0 flex items-center justify-center p-4">
        <TransitionChild as={Fragment}
          enter="ease-out duration-150" enterFrom="opacity-0 scale-[.98]" enterTo="opacity-100 scale-100"
          leave="ease-in duration-100" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-[.98]">
          <DialogPanel
            className="w-full flex flex-col"
            style={{
              maxWidth: width,
              maxHeight: '85vh',
              background: 'var(--apb-surface)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius)',
              boxShadow: 'var(--apb-shadow-float)',
            }}
          >
            <div className="flex justify-between items-start gap-4"
                 style={{ padding: '18px 20px 14px' }}>
              <div>
                <DialogTitle style={{ color: 'var(--apb-heading)', fontSize: '14px', fontWeight: 600, letterSpacing: '-.01em' }}>
                  {title}
                </DialogTitle>
                {description && (
                  <p style={{ color: 'var(--apb-muted)', fontSize: '12px', marginTop: '3px', maxWidth: '62ch' }}>
                    {description}
                  </p>
                )}
              </div>
              <button onClick={onClose} aria-label="Close"
                      style={{ color: 'var(--apb-muted)', borderRadius: 'var(--apb-radius-sm)', padding: '3px' }}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto" style={{ padding: '0 20px 18px' }}>
              {children}
            </div>

            {footer && (
              <div className="flex justify-end gap-2"
                   style={{ padding: '12px 20px', borderTop: '1px solid var(--apb-border)' }}>
                {footer}
              </div>
            )}
          </DialogPanel>
        </TransitionChild>
      </div>
    </HDialog>
  </Transition>
);

export default Dialog;

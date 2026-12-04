import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../../../../components/props/props.css';
import '../contentViewTableProperties.css';

/**
 * The dialog of the content-view table editor: rendered into <body>, a header with the title and a close
 * button, a scrolling body, a footer with the actions. The panel carries .apb-props, so fields inside look
 * like the properties panel (tokens, dark mode).
 */
export const ModalLayer: React.FC<{
  title: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, onClose, footer, children }) => {
  const { t } = useTranslation();
  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) onClose();
    };
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    // mousedown, not click: catches the press before anything inside reacts to it
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  useEffect(() => { modalRef.current?.focus(); }, []);

  return createPortal(
    <div className="apb-cvt-overlay">
      <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="apb-props apb-cvt-dialog">
        <div className="apb-cvt-dialog__header">
          <h2 id={titleId} className="apb-cvt-dialog__title">{title}</h2>
          <button type="button" className="apb-props-iconbutton" onClick={onClose}
            aria-label={t('close', { defaultValue: 'Close' })} title={t('close', { defaultValue: 'Close' })}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="apb-cvt-dialog__body">{children}</div>
        {footer && <div className="apb-cvt-dialog__footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};

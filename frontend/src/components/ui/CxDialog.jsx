import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { DialogShell } from './DialogShell';
import './capisco.css';
import './capisco-forms.css';
import './capisco-dialog.css';

/**
 * The one dialog frame of the administration: a compact title bar with close icon, a body that
 * scrolls on its own and a footer with the actions, while focus trap, Escape, overlay click and
 * aria-modal come from DialogShell. Props: size sm 480 / md 640 / lg 880 / xl 1180 (capped at the
 * viewport), footer and footerStart, onSubmit (body and footer become one form), error (inline notice
 * at the top), headerActions, and outsideClickCloses (default yes for sm/md, no for lg/xl).
 */
export const CxDialog = ({
  open = true,
  onClose,
  title,
  subtitle = undefined,
  icon = undefined,
  size = 'md',
  footer = undefined,
  footerStart = undefined,
  onSubmit = undefined,
  error = undefined,
  headerActions = undefined,
  role = undefined,
  titleId = undefined,
  closeLabel = 'Close',
  closeDisabled = false,
  bodyClassName = '',
  className = '',
  testId = undefined,
  outsideClickCloses = undefined,
  children,
}) => {
  const generated = useId();
  const headingId = titleId || `cx-dlg-${generated.replace(/:/g, '')}`;
  const width = SIZES[size] || size;
  // Forms and editors (lg/xl) keep what was typed: a click beside the panel no
  // longer closes them. Escape, the close icon and Cancel still do.
  const keepOnOutsideClick = outsideClickCloses === undefined ? (size === 'lg' || size === 'xl') : !outsideClickCloses;
  const panelRef = useRef(null);
  const outsidePress = useRef(false);
  useEffect(() => {
    if (!open || !keepOnOutsideClick) return undefined;
    const mark = (event) => { outsidePress.current = !!panelRef.current && !panelRef.current.contains(event.target); };
    document.addEventListener('pointerdown', mark, true);
    document.addEventListener('mousedown', mark, true);
    return () => { document.removeEventListener('pointerdown', mark, true); document.removeEventListener('mousedown', mark, true); };
  }, [open, keepOnOutsideClick]);
  const close = () => { if (!closeDisabled && onClose) onClose(); };
  const shellClose = () => {
    if (keepOnOutsideClick && outsidePress.current) { outsidePress.current = false; return; }
    close();
  };

  const content = (
    <>
      <div className={['cx-dlg__body', bodyClassName].filter(Boolean).join(' ')}>
        {error && <CxDialogError>{error}</CxDialogError>}
        {children}
      </div>
      {(footer || footerStart) && (
        <div className="cx-dlg__foot">
          {footerStart && <div className="cx-dlg__foot-start">{footerStart}</div>}
          {footer}
        </div>
      )}
    </>
  );

  return (
    <DialogShell open={open} onClose={shellClose} width={width} labelledBy={headingId} role={role}>
      <div ref={panelRef} className={['cx-dlg', `cx-dlg--${size}`, className].filter(Boolean).join(' ')} data-testid={testId}>
        <div className="cx-dlg__head">
          <div className="cx-dlg__titles">
            <h2 id={headingId} className="cx-dlg__title">
              {icon && <span className="cx-dlg__icon" aria-hidden="true">{icon}</span>}
              <span className="cx-dlg__title-text">{title}</span>
            </h2>
            {subtitle && <p className="cx-dlg__subtitle">{subtitle}</p>}
          </div>
          {headerActions && <div className="cx-dlg__head-actions">{headerActions}</div>}
          <button
            type="button"
            className="cx-btn cx-btn--icon cx-dlg__close"
            onClick={close}
            disabled={closeDisabled}
            aria-label={closeLabel}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        {onSubmit
          ? <form className="cx-dlg__frame" onSubmit={onSubmit} noValidate={false}>{content}</form>
          : <div className="cx-dlg__frame">{content}</div>}
      </div>
    </DialogShell>
  );
};

const SIZES = { sm: '480px', md: '640px', lg: '880px', xl: 'min(1180px, 96vw)' };

/**
 * A group of fields inside a dialog: a small uppercase title (and an optional
 * muted line), then its content. Replaces the coloured boxes and fieldsets.
 */
export const CxDialogSection = ({ title = undefined, help = undefined, actions = undefined, children, className = '', ...rest }) => (
  <section className={['cx-dlg-section', className].filter(Boolean).join(' ')} {...rest}>
    {(title || actions) && (
      <div className="cx-dlg-section__head">
        <div className="cx-dlg-section__titles">
          {title && <h3 className="cx-dlg-section__title">{title}</h3>}
          {help && <p className="cx-dlg-section__help">{help}</p>}
        </div>
        {actions && <div className="cx-dlg-section__actions">{actions}</div>}
      </div>
    )}
    {children}
  </section>
);

/**
 * A labelled field: label above (12px, muted), the control, then a help line
 * or - when something is wrong - the validation message in its place.
 *
 * @param span {@code 2} to take the full row of a two-column grid
 */
export const CxField = ({
  label = undefined, htmlFor = undefined, help = undefined, error = undefined, required = false,
  span = undefined, className = '', children, ...rest
}) => (
  <div className={['cx-dlg-field', span === 2 && 'cx-dlg-field--full', className].filter(Boolean).join(' ')} {...rest}>
    {label && (htmlFor
      ? <label htmlFor={htmlFor} className="cx-dlg-field__label">{label}{required && <span className="cx-dlg-field__req" aria-hidden="true"> *</span>}</label>
      : <span className="cx-dlg-field__label">{label}{required && <span className="cx-dlg-field__req" aria-hidden="true"> *</span>}</span>)}
    {children}
    {error
      ? <span className="cx-dlg-field__error" role="alert">{error}</span>
      : help && <span className="cx-dlg-field__help">{help}</span>}
  </div>
);

/** A two-column field grid (one column below 560px). */
export const CxFieldGrid = ({ cols = 2, className = '', children }) => (
  <div className={['cx-dlg-grid', cols === 3 && 'cx-dlg-grid--3', cols === 1 && 'cx-dlg-grid--1', className].filter(Boolean).join(' ')}>
    {children}
  </div>
);

/** The inline error notice at the top of a dialog body. */
export const CxDialogError = ({ children }) => (
  <div className="cx-notice cx-notice--danger cx-dlg__error" role="alert">
    <div className="cx-notice__body"><span className="cx-notice__text">{children}</span></div>
  </div>
);

export default CxDialog;

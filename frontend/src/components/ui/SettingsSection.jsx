import React, { useId, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import './capisco.css';
import './capisco-forms.css';

/**
 * The settings vocabulary of the administration screens: a compact title, one muted line of
 * purpose, label/field rows and, where a section saves on its own, an inline save bar at its foot.
 * No icon-and-grey-band card headers, no help paragraphs.
 */
export const SettingsSection = ({
  title,
  help = undefined,
  actions = undefined,
  children = undefined,
  footer = undefined,
  body = 'rows',
  className = '',
  ...rest
}) => {
  const headingId = useId();
  const bodyClass =
    body === 'flush' ? 'cx-section__body cx-section__body--flush' : body === 'pad' ? 'cx-section__body cx-section__body--pad' : 'cx-section__body';
  return (
    <section className={['cx-section', className].filter(Boolean).join(' ')} aria-labelledby={title ? headingId : undefined} {...rest}>
      {(title || actions) && (
        <div className="cx-section__head">
          <div className="cx-section__titles">
            {title && (
              <h2 id={headingId} className="cx-section__title">
                {title}
              </h2>
            )}
            {help && <p className="cx-section__help">{help}</p>}
          </div>
          {actions && <div className="cx-section__actions">{actions}</div>}
        </div>
      )}
      {children !== undefined && children !== null && children !== false && <div className={bodyClass}>{children}</div>}
      {footer}
    </section>
  );
};

/**
 * One label/field row. {@code htmlFor} ties the label to the control; when the
 * control is not a single input (a toggle with a word, two fields) leave it out.
 */
export const SettingsRow = ({ label, help = undefined, htmlFor = undefined, children, top = false }) => (
  <div className={top ? 'cx-form-row cx-form-row--top' : 'cx-form-row'}>
    <div>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="cx-form-row__label">
          {label}
        </label>
      ) : (
        <span className="cx-form-row__label">{label}</span>
      )}
      {help && <span className="cx-form-row__help">{help}</span>}
    </div>
    <div className="cx-form-row__control">{children}</div>
  </div>
);

/** A compact toggle (role="switch"). {@code label} is read out, not shown. */
export const Switch = ({ checked, onChange, label, disabled = false, title = undefined, id = undefined }) => (
  <button
    type="button"
    id={id}
    role="switch"
    aria-checked={!!checked}
    aria-label={label}
    title={title}
    disabled={disabled}
    className="cx-switch"
    onClick={() => onChange(!checked)}
  />
);

/**
 * The inline save bar at the foot of a section (or, {@code sticky}, of a page).
 * Says whether something is unsaved and offers discard and save.
 */
export const SaveBar = ({
  dirty = false,
  saving = false,
  onSave,
  onDiscard = undefined,
  saveLabel,
  discardLabel = undefined,
  dirtyLabel = undefined,
  cleanLabel = undefined,
  sticky = false,
  disabled = false,
  children = undefined
}) => (
  <div className={sticky ? 'cx-savebar cx-savebar--sticky' : 'cx-savebar'}>
    <span className={dirty ? 'cx-savebar__note cx-savebar__note--dirty' : 'cx-savebar__note'}>
      {dirty && <i className="cx-savebar__dot" aria-hidden="true" />}
      {dirty ? dirtyLabel : cleanLabel}
    </span>
    {children}
    {onDiscard && (
      <button type="button" className="cx-btn" onClick={onDiscard} disabled={!dirty || saving}>
        {discardLabel}
      </button>
    )}
    <button type="button" className="cx-btn cx-btn--primary" onClick={onSave} disabled={disabled || saving}>
      {saveLabel}
    </button>
  </div>
);

/**
 * Compact underline tabs with the ui/Tabs contract (ARIA tab pattern, arrow keys); `tabs` is [{id, label, count}]. The
 * caller renders the panel with id `${idBase}-panel` and aria-labelledby `${idBase}-tab-${active}`.
 */
export const CxTabs = ({ tabs, active, onChange, label, idBase }) => {
  const refs = useRef({});
  const move = index => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  const onKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      move(index + 1);
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      move(index - 1);
    }
    if (e.key === 'Home') {
      e.preventDefault();
      move(0);
    }
    if (e.key === 'End') {
      e.preventDefault();
      move(tabs.length - 1);
    }
  };
  return (
    <div role="tablist" aria-label={label} className="cx-tabs">
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={el => {
              refs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idBase}-panel`}
            tabIndex={selected ? 0 : -1}
            className="cx-tabs__tab"
            onClick={() => onChange(tab.id)}
            onKeyDown={e => onKeyDown(e, index)}
          >
            {tab.label}
            {tab.count !== undefined && tab.count !== null && <span className="cx-tabs__count">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
};

const NOTICE_ICONS = { info: Info, warn: AlertTriangle, danger: XCircle, ok: CheckCircle2 };

/** A calm callout: a thin coloured edge, one icon, a title and/or a line. */
export const Notice = ({
  tone = 'info',
  title = undefined,
  children = undefined,
  onClose = undefined,
  closeLabel = 'Close',
  role = undefined,
  icon = true
}) => {
  const Icon = NOTICE_ICONS[tone] || Info;
  return (
    <div className={`cx-notice cx-notice--${tone}`} role={role}>
      {icon && <Icon size={14} aria-hidden="true" />}
      <div className="cx-notice__body">
        {title && <span className="cx-notice__title">{title}</span>}
        {children && <div className="cx-notice__text">{children}</div>}
      </div>
      {onClose && (
        <button type="button" className="cx-notice__close" onClick={onClose} aria-label={closeLabel}>
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

/** A calm empty state: title and one line. */
export const CxEmpty = ({ title, children = undefined }) => (
  <div className="cx-empty">
    <p className="cx-empty__title">{title}</p>
    {children && <p className="cx-empty__text">{children}</p>}
  </div>
);

export default SettingsSection;

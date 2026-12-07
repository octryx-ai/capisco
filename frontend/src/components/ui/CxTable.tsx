import type { ButtonHTMLAttributes, ComponentType, CSSProperties, ReactNode } from 'react';
import './capisco.css';
import './capisco-data.css';

/** One column of a table card; a hidden label stays readable for screen readers only. */
export interface CxColumn {
  label: string;
  align?: 'left' | 'right';
  width?: string;
  hidden?: boolean;
}

/** The table frame of every list: header row, rows, and one quiet line when there is nothing. */
export function CxTableCard({ caption, columns, empty, hasRows, children }: {
  caption: string;
  columns: CxColumn[];
  empty: ReactNode;
  hasRows: boolean;
  children: ReactNode;
}) {
  return (
    <div className="cx-table-card">
      <div className="overflow-x-auto">
        <table className="cx-table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map(c => (
                <th key={c.label} scope="col" style={{ textAlign: c.align || 'left', width: c.width }}>
                  {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hasRows ? children : (
              <tr><td colSpan={columns.length} className="cx-empty">{empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** A quiet icon button of a row or header; the label is its tooltip and accessible name. */
export function CxIconButton({ label, icon, onClick, danger = false, disabled = false, type = 'button' }: {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={`cx-btn cx-btn--icon${danger ? ' cx-btn--danger' : ''}`} title={label}
            aria-label={label} disabled={disabled} onClick={onClick}>
      {icon}
    </button>
  );
}

const TONE_CLASS: Record<string, string> = {
  ok: 'cx-badge cx-badge--ok', warn: 'cx-badge cx-badge--warn', danger: 'cx-badge cx-badge--danger',
  info: 'cx-badge cx-badge--info', idle: 'cx-badge'
};

/** A state as a small badge in the tone of its meaning. */
export function CxBadge({ tone = 'idle', title, children }: { tone?: 'ok' | 'warn' | 'danger' | 'info' | 'idle'; title?: string; children: ReactNode }) {
  return <span className={TONE_CLASS[tone] || 'cx-badge'} title={title}>{children}</span>;
}

/** A bordered card for content that is not a table (forms on a page, previews, details). */
export function CxCard({ title, actions, children, className = '', style }: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <section className={['cx-table-card', 'cx-card', className].filter(Boolean).join(' ')} style={style}>
      {(title || actions) && (
        <div className="cx-card__head">
          {title && <h2 className="cx-card__title">{title}</h2>}
          {actions && <div className="cx-card__actions">{actions}</div>}
        </div>
      )}
      <div className="cx-card__body">{children}</div>
    </section>
  );
}

/** One quiet block when a card or list has nothing to show: optional icon, title, line and actions. */
export function CxEmpty({ title, description, icon: Icon, children }: {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  children?: ReactNode;
}) {
  const plain = title === undefined && description === undefined && !Icon;
  return (
    <div className="cx-table-card">
      <div className="cx-empty">
        {Icon && <span className="cx-empty__icon"><Icon size={18} aria-hidden /></span>}
        {title !== undefined && <div className="cx-empty__title">{title}</div>}
        {description && <div className="cx-empty__text">{description}</div>}
        {plain ? children : children && <div className="cx-empty__actions">{children}</div>}
      </div>
    </div>
  );
}

const KIND_CLASS: Record<string, string> = {
  primary: 'cx-btn cx-btn--primary', default: 'cx-btn', ghost: 'cx-btn cx-btn--ghost', danger: 'cx-btn cx-btn--danger'
};

/** The one button: primary for the main action, default beside it, ghost for quiet actions, danger in confirmations. */
export function CxButton({ kind = 'default', size, className = '', children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'default' | 'ghost' | 'danger'; size?: 'sm' }) {
  return (
    <button {...rest} className={[KIND_CLASS[kind] || 'cx-btn', size === 'sm' && 'cx-btn--sm', className].filter(Boolean).join(' ')}>
      {children}
    </button>
  );
}

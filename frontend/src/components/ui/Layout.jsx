import React from 'react';
import { ChevronRight, Info, Search } from 'lucide-react';
import './capisco.css';

/**
 * The compact header every administration screen shares: title with count badge, search and
 * filters in one row, actions as 28px buttons, the purpose behind an info mark. Besides title and info
 * it takes count, breadcrumb ({label, onClick | href}[]), search ({value, onChange, placeholder}),
 * filters and meta; children are the actions, and eyebrow is accepted but not drawn.
 */
export const PageHeader = ({
  eyebrow = undefined,
  title,
  description = undefined,
  children = undefined,
  count = undefined,
  breadcrumb = undefined,
  search = undefined,
  filters = undefined,
  meta = undefined,
}) => {
  const describedBy = React.useId();
  const hasDescription = description !== undefined && description !== null && description !== '';
  const plainDescription = typeof description === 'string' ? description : undefined;
  return (
    <div className="cx-header">
      <div className="cx-header__left">
        {Array.isArray(breadcrumb) && breadcrumb.length > 0 && (
          <nav className="cx-crumbs" aria-label="Breadcrumb">
            {breadcrumb.map((crumb, i) => (
              <React.Fragment key={`${crumb.label}-${i}`}>
                {crumb.href ? (
                  <a className="cx-crumbs__link" href={crumb.href}>{crumb.label}</a>
                ) : (
                  <button type="button" className="cx-crumbs__link" onClick={crumb.onClick}>{crumb.label}</button>
                )}
                <ChevronRight size={14} className="cx-crumbs__sep" aria-hidden="true" />
              </React.Fragment>
            ))}
          </nav>
        )}
        <h1 className="cx-header__title" aria-describedby={hasDescription ? describedBy : undefined}>{title}</h1>
        {hasDescription && (
          <span className="cx-header__info" title={plainDescription}>
            <Info size={13} aria-hidden="true" />
            <span id={describedBy} className="sr-only">{description}</span>
          </span>
        )}
        {count !== undefined && count !== null && <span className="cx-badge">{count}</span>}
        {meta && <span className="cx-header__meta">{meta}</span>}
        {search && (
          <div className="cx-search">
            <Search size={13} aria-hidden="true" />
            <input
              type="text"
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              placeholder={search.placeholder || 'Search'}
              aria-label={search.ariaLabel || search.placeholder || 'Search'}
            />
          </div>
        )}
        {filters}
      </div>
      {children && <div className="cx-header__controls">{children}</div>}
    </div>
  );
};

/**
 * The segmented filter of the Capisco header: a handful of mutually exclusive
 * views of one list ("All / Active / Inactive").
 */
export const Segmented = ({ options, value, onChange, ariaLabel = undefined }) => (
  <div className="cx-seg" role="group" aria-label={ariaLabel}>
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);



/**
 * Waiting, said once: an accent ring with an optional word beneath, for a whole page or a small
 * tile. role="status" tells a screen reader that something is happening.
 */
export const Loading = ({ label = undefined, inline = false }) => (
  <div role="status" aria-live="polite"
       className="flex flex-col items-center justify-center"
       style={{ padding: inline ? 'var(--apb-space-block)' : 'calc(var(--apb-space-section) * 2)' }}>
    <span
      aria-hidden="true"
      className="animate-spin"
      style={{
        width: inline ? '16px' : '24px',
        height: inline ? '16px' : '24px',
        border: '2px solid var(--apb-border)',
        borderTopColor: 'var(--apb-primary)',
        borderRadius: '999px',
      }}
    />
    {label && (
      <span style={{ marginTop: 'var(--apb-space-related)', fontSize: 'var(--apb-text-label)',
                     color: 'var(--apb-muted)' }}>{label}</span>
    )}
  </div>
);


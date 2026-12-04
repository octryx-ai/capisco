import React, { useRef } from 'react';

/**
 * A row of tabs a keyboard can walk (arrow keys, Home/End) as the ARIA tab pattern describes; the
 * caller renders the panel with role="tabpanel", id `${idBase}-panel` and aria-labelledby
 * `${idBase}-tab-${active}`. Each tab is {id, label, hint, marker, markerLabel}: hint is a muted word
 * after the label, marker a dot for 'missing' or 'stale' that markerLabel reads out.
 */
export const Tabs = ({ tabs, active, onChange, label, idBase }) => {
  const refs = useRef({});
  const move = (index) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  const onKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(index - 1); }
    if (e.key === 'Home') { e.preventDefault(); move(0); }
    if (e.key === 'End') { e.preventDefault(); move(tabs.length - 1); }
  };
  return (
    <div role="tablist" aria-label={label} className="flex items-end gap-4 overflow-x-auto"
         style={{ borderBottom: '1px solid var(--apb-border)' }}>
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[tab.id] = el; }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idBase}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className="inline-flex items-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            style={{
              gap: '6px',
              padding: '8px 2px 7px',
              marginBottom: '-1px',
              fontSize: '14px',
              fontWeight: selected ? 600 : 500,
              color: selected ? 'var(--apb-heading)' : 'var(--apb-muted)',
              borderBottom: `2px solid ${selected ? 'var(--apb-primary)' : 'transparent'}`,
              borderRadius: 0,
            }}
          >
            {tab.label}
            {tab.hint && <span style={{ fontSize: '11px', fontWeight: 400, color: 'var(--apb-muted)' }}>{tab.hint}</span>}
            {tab.marker && (
              <>
                <i aria-hidden="true" style={{
                  width: '6px', height: '6px', borderRadius: '999px', flexShrink: 0, color: 'var(--apb-text)',
                  background: tab.marker === 'missing' ? 'transparent' : '#d08700',
                  border: tab.marker === 'missing' ? '1.5px solid var(--apb-muted)' : 'none',
                }} />
                <span className="sr-only">{tab.markerLabel}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
};

/**
 * One tab per active language, the default first and marked.
 *
 * @param languages {@code [{code, name, isDefault}]} from the languages table,
 *        never a list typed into the screen
 * @param state     per code: {@code 'missing'}, {@code 'stale'} or nothing
 */
export const LanguageTabs = ({ languages, active, onChange, state = {}, labels, idBase }) => (
  <Tabs
    idBase={idBase}
    label={labels.tabs}
    active={active}
    onChange={onChange}
    tabs={languages.map((l) => ({
      id: l.code,
      label: l.name,
      hint: l.isDefault ? labels.default : null,
      marker: state[l.code] || null,
      markerLabel: state[l.code] === 'stale' ? labels.stale : labels.missing,
    }))}
  />
);

export default Tabs;

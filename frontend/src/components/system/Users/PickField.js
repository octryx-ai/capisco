import React from 'react';
import { Search, X, Plus } from 'lucide-react';

/**
 * A search field with a result list and the chosen values as removable tokens below, used by the role and group pickers
 * (`results`: [{key, name, badge, description, onPick}], `tokens`: [{key, label, icon, suffix, onRemove}]). The list is
 * positioned against the field's own wrapper so it never grows wider than the dialog.
 */
const PickField = ({
  id, value, onChange, placeholder, disabled = false, open, results, emptyText,
  loading = false, loadingText = '', tokens, noneText, removeLabel,
}) => (
  <div className="cx-dlg-field__stack" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <div style={{ position: 'relative' }}>
      <div className="cx-dlg-search">
        <input
          type="text"
          id={id}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          className="cx-dlg-input"
          autoComplete="off"
        />
        <Search size={14} aria-hidden="true" />
      </div>
      {open && (
        <div className="cx-dlg-pop" role="listbox">
          {loading ? (
            <div className="cx-dlg-pop__empty">{loadingText}</div>
          ) : (
            <>
              {results.map(item => (
                <button key={item.key} type="button" role="option" aria-selected="false"
                        className="cx-dlg-pop__item" onClick={item.onPick}>
                  <span className="cx-dlg-pop__line">
                    <Plus size={13} aria-hidden="true" />
                    <span className="cx-dlg-pop__name">{item.name}</span>
                    {item.badge}
                  </span>
                  {item.description && <span className="cx-dlg-pop__desc" style={{ display: 'block' }}>{item.description}</span>}
                </button>
              ))}
              {results.length === 0 && <div className="cx-dlg-pop__empty">{emptyText}</div>}
            </>
          )}
        </div>
      )}
    </div>
    <div className="cx-dlg-tokens">
      {tokens.length > 0 ? tokens.map(token => (
        <span key={token.key} className="cx-dlg-token">
          {token.icon}
          {token.label}
          {token.suffix}
          <button type="button" className="cx-dlg-token__x" onClick={token.onRemove}
                  aria-label={`${removeLabel} ${typeof token.label === 'string' ? token.label : ''}`.trim()}>
            <X size={12} aria-hidden="true" />
          </button>
        </span>
      )) : <span className="cx-dlg-tokens__empty">{noneText}</span>}
    </div>
  </div>
);

export default PickField;

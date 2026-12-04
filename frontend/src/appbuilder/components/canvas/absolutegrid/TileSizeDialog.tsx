import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TileSizeDraft } from './useTileSizeDialog';

interface TileSizeDialogProps {
  draft: TileSizeDraft;
  onChange: (draft: TileSizeDraft | null) => void;
  onApply: () => void;
  /** Column mode: the width is fixed by the columns, so its field is disabled. */
  widthFollowsColumns: boolean;
}

/** Modal for typing a tile's width and height in pixels. */
export const TileSizeDialog: React.FC<TileSizeDialogProps> = ({ draft, onChange, onApply, widthFollowsColumns }) => {
  const { t } = useTranslation();
  // Whether the press began on the backdrop: only then may the click close the dialog.
  const backdropDownRef = useRef(false);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') onApply();
    if (e.key === 'Escape') onChange(null);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0,0,0,0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
      onClick={e => {
        // Close only on a complete click (down and up) on the backdrop, so dragging out of a field keeps the entries.
        if (e.target === e.currentTarget && backdropDownRef.current) {
          onChange(null);
        }
        backdropDownRef.current = false;
      }}
      onMouseDown={e => {
        backdropDownRef.current = e.target === e.currentTarget;
        e.stopPropagation();
      }}
    >
      <div
        style={{
          color: 'var(--apb-text, #4a5058)',
          background: 'var(--apb-surface, #ffffff)',
          borderRadius: 'var(--apb-radius)',
          padding: '16px 20px',
          minWidth: '260px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
        }}
      >
        <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>{t('editor.setSize', { defaultValue: 'Set size' })}</div>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
          <label style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', flex: 1 }}>
            {t('props.common.widthPx', { defaultValue: 'Width (px)' })}
            <input
              type="number"
              min={1}
              autoFocus={!widthFollowsColumns}
              disabled={widthFollowsColumns}
              title={
                widthFollowsColumns ? t('editor.widthFollowsColumnsHelp', { defaultValue: 'Width follows the column layout of this container' }) : undefined
              }
              value={draft.width}
              onChange={e => onChange({ ...draft, width: e.target.value })}
              onKeyDown={handleKeyDown}
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '6px 8px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                background: widthFollowsColumns ? 'var(--apb-surface-alt, #f3f4f6)' : 'var(--apb-surface, #ffffff)',
                color: 'var(--apb-text, #4a5058)'
              }}
            />
            {widthFollowsColumns && (
              <span style={{ display: 'block', fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginTop: '2px' }}>
                {t('editor.widthFollowsColumns', { defaultValue: 'Width follows the column layout' })}
              </span>
            )}
          </label>
          <label style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', flex: 1 }}>
            {t('editor.heightPx', { defaultValue: 'Height (px)' })}
            <input
              type="number"
              min={1}
              autoFocus={widthFollowsColumns}
              value={draft.height}
              onChange={e => onChange({ ...draft, height: e.target.value })}
              onKeyDown={handleKeyDown}
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '6px 8px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)'
              }}
            />
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            onClick={() => onChange(null)}
            style={{
              color: 'var(--apb-text, #4a5058)',
              padding: '6px 12px',
              border: '1px solid var(--apb-border, #e8e9ec)',
              background: 'var(--apb-surface-sunken, #f9fafb)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer'
            }}
          >
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            onClick={onApply}
            style={{ padding: '6px 12px', border: 'none', background: '#2f5ba8', color: 'white', borderRadius: 'var(--apb-radius-sm)', cursor: 'pointer' }}
          >
            {t('filterbar.apply', { defaultValue: 'Apply' })}
          </button>
        </div>
      </div>
    </div>
  );
};

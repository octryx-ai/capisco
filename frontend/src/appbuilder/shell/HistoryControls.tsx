import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { History, Redo2, Undo2 } from 'lucide-react';
import { useAppBuilderStore } from '../store';

/** Undo / redo buttons and the session history timeline popover. */
export const HistoryControls: React.FC<{
  historyOpen: boolean;
  setHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
}> = ({ historyOpen, setHistoryOpen }) => {
  const { t } = useTranslation();
  const history = useAppBuilderStore((state) => state.history);
  const undo = useAppBuilderStore((state) => state.undo);
  const redo = useAppBuilderStore((state) => state.redo);

  const handleUndo = () => {
    if (history.past.length === 0) return;
    undo();
  };
  const handleRedo = () => {
    if (history.future.length === 0) return;
    redo();
  };
  const handleJumpHistory = useCallback((steps: number) => {
    if (steps < 0) {
      for (let i = 0; i < Math.abs(steps); i++) undo();
    } else if (steps > 0) {
      for (let i = 0; i < steps; i++) redo();
    }
    setHistoryOpen(false);
  }, [undo, redo, setHistoryOpen]);

  return (
    <div className="ab-rev-wrap">
      <div className="ab-seg" role="group" aria-label={t('editor.history', { defaultValue: 'History' })}>
        <button
          type="button"
          className="ab-seg-btn"
          onClick={handleUndo}
          disabled={history.past.length === 0}
          title={t('editor.undo', { defaultValue: 'Undo (⌘Z)' })}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="ab-seg-btn"
          onClick={handleRedo}
          disabled={history.future.length === 0}
          title={t('editor.redo', { defaultValue: 'Redo (⌘⇧Z)' })}
        >
          <Redo2 size={14} />
        </button>
        <button
          type="button"
          className="ab-seg-btn"
          data-active={historyOpen || undefined}
          onClick={() => setHistoryOpen((v) => !v)}
          disabled={history.past.length === 0 && history.future.length === 0}
          title={t('editor.historyTimeline', { defaultValue: 'History timeline' })}
        >
          <History size={13} />
          {history.past.length > 0 && (
            <span style={{ fontSize: '11px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
              {history.past.length}
            </span>
          )}
        </button>
      </div>

      {historyOpen && (
        <div className="ab-rev-menu" role="menu">
          <div className="ab-ctx-head">
            <span className="ab-ctx-title">{t('editor.historyTimeline', { defaultValue: 'Session History' })}</span>
            <span className="ab-ctx-id">{history.past.length} undo · {history.future.length} redo</span>
          </div>
          {history.future.slice(0, 6).map((_, idx) => (
            <button
              key={`redo-${idx}`}
              type="button"
              className="ab-rev-item"
              onClick={() => handleJumpHistory(idx + 1)}
            >
              <span>Redo +{idx + 1}</span>
            </button>
          ))}
          <div className="ab-rev-item" data-active="true" style={{ cursor: 'default' }}>
            <span>Current state</span>
          </div>
          {history.past.slice(-8).reverse().map((snap, idx) => (
            <button
              key={`undo-${idx}`}
              type="button"
              className="ab-rev-item"
              onClick={() => handleJumpHistory(-(idx + 1))}
            >
              <span>Step -{idx + 1}</span>
              <span className="ab-tree-pill">{snap.length} sec</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

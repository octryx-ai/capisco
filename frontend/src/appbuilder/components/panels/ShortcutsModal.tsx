import React, { useEffect, useRef } from 'react';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Keyboard, X } from 'lucide-react';
import type { TFunc } from '../../../utils/translateFunction';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

// Literal keys on purpose, so the i18n seed check can follow every one of them.
const shortcutGroups = (t: TFunc) => [
  {
    id: 'insert',
    title: t('studio.keys.groupInsert', { defaultValue: 'Insert & navigation' }),
    items: [
      { keys: ['/'], desc: t('studio.keys.quickInsert', { defaultValue: 'Open Quick Insert & studio commands' }) },
      { keys: ['⌘/Ctrl', '⇧', 'P'], desc: t('studio.keys.quickInsertAnywhere', { defaultValue: 'Open Quick Insert from anywhere' }) },
      { keys: ['P'], desc: t('studio.keys.togglePreview', { defaultValue: 'Toggle edit / live preview' }) },
      { keys: ['?'], desc: t('studio.keys.showShortcuts', { defaultValue: 'Show keyboard shortcuts' }) }
    ]
  },
  {
    id: 'selection',
    title: t('studio.keys.groupSelection', { defaultValue: 'Selection & focus' }),
    items: [
      { keys: ['⇧', 'F'], desc: t('studio.keys.focusEditor', { defaultValue: 'Open the widget focus editor' }) },
      { keys: ['Esc'], desc: t('studio.keys.escape', { defaultValue: 'Close dialog or clear the selection' }) },
      { keys: ['⌘/Ctrl', 'D'], desc: t('studio.keys.duplicate', { defaultValue: 'Duplicate the selected widget or section' }) },
      { keys: ['Delete'], desc: t('studio.keys.delete', { defaultValue: 'Remove the selected widget or section' }) }
    ]
  },
  {
    id: 'clipboard',
    title: t('studio.keys.groupClipboard', { defaultValue: 'Clipboard & structure' }),
    items: [
      { keys: ['⌘/Ctrl', 'C'], desc: t('studio.keys.copy', { defaultValue: 'Copy the selected widget' }) },
      { keys: ['⌘/Ctrl', 'V'], desc: t('studio.keys.paste', { defaultValue: 'Paste the copied widget into the active section' }) },
      { keys: ['Alt', '↑ / ↓'], desc: t('studio.keys.move', { defaultValue: 'Move the selected section or widget up / down' }) },
      { keys: ['⌘/Ctrl', 'Z'], desc: t('studio.keys.undo', { defaultValue: 'Undo the last change (with Shift: redo)' }) },
      { keys: ['⌘/Ctrl', 'S'], desc: t('studio.keys.save', { defaultValue: 'Save draft' }) }
    ]
  }
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="ab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.shortcutsTitle', { defaultValue: 'Studio Keyboard Shortcuts' })}
      onClick={onClose}
    >
      <div className="ab-modal ab-shortcuts-modal" onClick={e => e.stopPropagation()}>
        <div className="ab-modal-head">
          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={15} />
            <span>{t('editor.shortcutsTitle', { defaultValue: 'Studio Keyboard Shortcuts' })}</span>
          </h3>
          <button type="button" className="ab-btn ab-btn-icon" onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}>
            <X size={14} />
          </button>
        </div>

        <div className="ab-modal-body ab-shortcuts-body">
          {shortcutGroups(t).map(group => (
            <div key={group.id} className="ab-shortcuts-group">
              <div className="ab-shortcuts-group-title">{group.title}</div>
              {group.items.map(row => (
                <div key={row.desc} className="ab-shortcuts-row">
                  <span>{row.desc}</span>
                  <span className="ab-shortcuts-keys">
                    {row.keys.map(k => (
                      <kbd key={k} className="ab-kbd">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ShortcutsModal;

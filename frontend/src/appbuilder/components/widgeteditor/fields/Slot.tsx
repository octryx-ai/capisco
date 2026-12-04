import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';

/**
 * One box of the "by fields" grid: caption, chosen items as chips (each with its own settings panel) and a "+".
 * `note` replaces the box when the tile type has no use for it.
 */
export const Slot: React.FC<{
  label: string;
  note?: string;
  children?: React.ReactNode;
  /** the picker shown under "+"; null hides "+" */
  picker?: ((close: () => void) => React.ReactNode) | null;
  addLabel?: string;
}> = ({ label, note, children, picker, addLabel }) => {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  return (
    <div className="apb-we-slot" role="group" aria-label={label}>
      <span className="apb-cb-lbl">{label}</span>
      {note ? <div className="apb-we-box apb-we-box--off">{note}</div> : (
        <div className="apb-we-box">
          {children}
          {picker && (
            <span className="apb-we-anchor">
              <button type="button" className="apb-we-add" aria-expanded={adding} onClick={() => setAdding(!adding)}
                aria-label={addLabel || t('widgetEditor.slot.add', { defaultValue: 'Add' })} title={addLabel}>
                <Plus size={13} aria-hidden="true" />
              </button>
              {adding && picker(() => setAdding(false))}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/** A chosen item; a click opens its settings (`panel`). */
export const Chip: React.FC<{
  text: React.ReactNode;
  hint?: string;
  tone?: 'metric' | 'plain' | 'muted';
  panel?: (close: () => void) => React.ReactNode;
  label: string;
}> = ({ text, hint, tone = 'plain', panel, label }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="apb-we-anchor">
      <button type="button" className={`apb-we-chip apb-we-chip--${tone}`} aria-expanded={panel ? open : undefined}
        aria-label={label} title={hint} onClick={() => panel && setOpen(!open)}>
        {text}
      </button>
      {open && panel && panel(() => setOpen(false))}
    </span>
  );
};

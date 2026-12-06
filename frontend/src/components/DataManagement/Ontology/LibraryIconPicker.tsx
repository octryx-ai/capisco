import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { builtinIconInfo } from '../../../appbuilder/icons/builtinIcons';
import { knownIconKeys, loadIconLibrary, uploadedIcons, useIconLibraryVersion } from '../../../appbuilder/icons/iconLibrary';
import { TypeIcon } from '../../Objects/TypeIcon';

interface LibraryIconPickerProps {
  value: string;
  label: string;
  onChange: (key: string) => void;
}

/** Picks an icon of the icon library (built-in and uploaded) from a searchable grid; nothing is typed in. */
export const LibraryIconPicker: React.FC<LibraryIconPickerProps> = ({ value, label, onChange }) => {
  const { t } = useTranslation();
  const version = useIconLibraryVersion();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const gridId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadIconLibrary();
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const keys = useMemo(() => {
    const uploads = new Map(uploadedIcons().map(u => [u.key, u.label] as const));
    const q = filter.trim().toLowerCase();
    return knownIconKeys()
      .map(key => ({ key, name: uploads.get(key) || builtinIconInfo(key)?.label || key }))
      .filter(i => !q || `${i.key} ${i.name}`.toLowerCase().includes(q));
  }, [filter, version]);

  return (
    <div className="ont-iconpick" ref={root}>
      <button type="button" className="ont-iconpick__button" aria-label={label} aria-expanded={open} aria-controls={gridId}
        onClick={() => setOpen(o => !o)}>
        <TypeIcon icon={value} size={16} />
        <span>{builtinIconInfo(value)?.label || value}</span>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div className="ont-iconpick__panel" id={gridId} role="dialog" aria-label={label}>
          <input type="search" autoFocus value={filter} onChange={e => setFilter(e.target.value)}
            placeholder={t('ontology.icon.search', { defaultValue: 'Search icons' })} aria-label={t('ontology.icon.search', { defaultValue: 'Search icons' })} />
          <div className="ont-iconpick__grid" role="listbox" aria-label={label}>
            {keys.map(i => (
              <button key={i.key} type="button" role="option" aria-selected={i.key === value} title={i.name}
                className={`ont-iconpick__item${i.key === value ? ' is-selected' : ''}`}
                onClick={() => {
                  onChange(i.key);
                  setOpen(false);
                }}>
                <TypeIcon icon={i.key} size={18} />
                <span>{i.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

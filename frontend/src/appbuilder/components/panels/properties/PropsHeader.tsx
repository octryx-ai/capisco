import React from 'react';
import { PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Panel header: what is selected. Widget icon, its name (title, else the human
 * type label), the type and the id in mono - this replaces the separate
 * "Element type" row.
 */
export const PropsHeader: React.FC<{
  icon?: React.ReactNode;
  name: string;
  typeLabel?: string;
  id?: string;
  /** Extra header buttons before "Minimize" (e.g. the focus editor). */
  actions?: React.ReactNode;
  onMinimize: () => void;
}> = ({ icon, name, typeLabel, id, actions, onMinimize }) => {
  const { t } = useTranslation();
  return (
    <div className="apb-props-header">
      {icon && <span className="apb-props-header__icon" aria-hidden="true">{icon}</span>}
      <div className="apb-props-header__text">
        <h2 className="apb-props-header__name" title={name}>{name}</h2>
        {(typeLabel || id) && <div className="apb-props-header__meta">
          {typeLabel && typeLabel !== name && <span>{typeLabel}</span>}
          {typeLabel && typeLabel !== name && id && <span aria-hidden="true">·</span>}
          {id && <code title={id}>{id}</code>}
        </div>}
      </div>
      {actions}
      <button type="button" className="apb-props-iconbutton" onClick={onMinimize}
        aria-label={t('editor.minimize', { defaultValue: 'Minimize' })} title={t('editor.minimize', { defaultValue: 'Minimize' })}>
        <PanelRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
};

/** A short, single-line title worth showing as the widget's name (not HTML or a text body). */
export const headerName = (content: unknown): string => {
  if (typeof content !== 'string') return '';
  const text = content.trim();
  if (!text || text.length > 80 || /[\n<]/.test(text)) return '';
  return text;
};

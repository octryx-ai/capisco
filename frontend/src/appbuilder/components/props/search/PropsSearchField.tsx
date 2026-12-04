import React from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The sticky "Search settings…" field at the top of the panel. */
export const PropsSearchField: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const label = t('props.panel.search', { defaultValue: 'Search settings…' });
  return (
    <div className="apb-props-search">
      <Search size={14} aria-hidden="true" className="apb-props-search__icon" />
      <input type="search" value={value} placeholder={label} aria-label={label}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape' && value) { event.stopPropagation(); onChange(''); } }} />
    </div>
  );
};

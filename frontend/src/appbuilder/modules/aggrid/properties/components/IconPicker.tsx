import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_CATALOG, ICON_OPTIONS, IconRenderer } from '../../shared/iconCatalog';

interface IconPickerProps {
  value?: string;
  onChange: (value: string) => void;
}

const buttonStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '8px',
  border: '1px solid var(--apb-border, #e8e9ec)',
  borderRadius: 'var(--apb-radius)',
  backgroundColor: 'var(--apb-surface, #ffffff)',
  cursor: 'pointer',
  fontSize: '11px',
  gap: '6px'
};

const IconPicker: React.FC<IconPickerProps> = ({ value, onChange }) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    const base = ICON_OPTIONS.filter(option => {
      if (!term) return true;
      return option.label.toLowerCase().includes(term) || option.value.toLowerCase().includes(term);
    });
    return base.slice(0, term ? 200 : 80);
  }, [search]);

  const renderIcon = (iconName: string) => {
    const renderer: IconRenderer | undefined = ICON_CATALOG[iconName];
    if (!renderer) return null;
    return renderer({ size: 20 });
  };

  return (
    <div
      style={{
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        padding: '12px',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        boxShadow: '0 10px 20px rgba(15, 23, 42, 0.12)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('props.iconPicker.search', { defaultValue: 'Search icons…' })}
          style={{
            flex: 1,
            padding: '8px 10px',
            borderRadius: 'var(--apb-radius)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            fontSize: '14px'
          }}
        />
        {value && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--apb-text, #4a5058)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '20px' }}>{renderIcon(value)}</span>
            <span>{value}</span>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
          gap: '8px',
          maxHeight: '260px',
          overflowY: 'auto'
        }}
      >
        {items.map(option => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            style={{
              ...buttonStyle,
              // Theme tokens: the picker also serves the shared IconField and must follow dark mode.
              borderColor: option.value === value ? 'var(--apb-primary)' : 'var(--apb-border)',
              backgroundColor: option.value === value ? 'color-mix(in srgb, var(--apb-primary) 14%, var(--apb-surface))' : 'var(--apb-surface)',
              color: option.value === value ? 'var(--apb-primary)' : 'var(--apb-heading)'
            }}
          >
            <span style={{ fontSize: '18px', display: 'inline-flex' }}>{renderIcon(option.value)}</span>
            <span style={{ textAlign: 'center' }}>{option.label}</span>
          </button>
        ))}
      </div>

      {items.length === 0 && (
        <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)', textAlign: 'center' }}>
          {t('props.iconPicker.noResults', { defaultValue: 'No icons found.' })}
        </div>
      )}
    </div>
  );
};

export default IconPicker;

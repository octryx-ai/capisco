import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { ColorField, IconField, PropField, PropRow } from '../../../../../components/props';
import { ICON_CATALOG, IconRenderer } from '../../../shared/iconCatalog';
import type { ValueMapping } from '../../../shared/types';

type DisplayMode = '' | 'icon' | 'icon-text' | 'badge';

const displayModeOf = (mapping: ValueMapping): DisplayMode =>
  mapping.customRenderer === 'icon' ? (mapping.iconDisplayMode === 'icon' ? 'icon' : 'icon-text') : mapping.customRenderer === 'badge' ? 'badge' : '';

const previewIcon = (mapping: ValueMapping): IconRenderer => {
  if (mapping.iconName && ICON_CATALOG[mapping.iconName]) return ICON_CATALOG[mapping.iconName];
  const fallback: Record<string, IconRenderer | undefined> = {
    success: ICON_CATALOG['CheckCircle'],
    warning: ICON_CATALOG['AlertTriangle'],
    error: ICON_CATALOG['AlertCircle'],
    critical: ICON_CATALOG['AlertCircle'],
    info: ICON_CATALOG['Info']
  };
  return (
    fallback[(mapping.displayValue || '').toString().toLowerCase()] || ICON_CATALOG['Info'] || (({ size = 16 }) => <span style={{ fontSize: size }}>?</span>)
  );
};

/** The source values of a mapping: sourceValues plus the legacy single sourceValue. */
const sourcesOf = (mapping: ValueMapping): string[] => {
  const sources: string[] = Array.isArray(mapping.sourceValues) ? mapping.sourceValues.map(entry => String(entry)) : [];
  if (mapping.sourceValue != null && mapping.sourceValue !== '' && !sources.includes(String(mapping.sourceValue))) sources.push(String(mapping.sourceValue));
  return sources;
};

/**
 * One value mapping: which source values, what the cell shows instead, and
 * how (text, icon, icon + text, badge). Writes the same mapping keys as the
 * former inline editor.
 */
export const ValueMappingRow: React.FC<{
  mapping: ValueMapping;
  index: number;
  onChange: (next: ValueMapping) => void;
  onRemove: () => void;
}> = ({ mapping, index, onChange, onRemove }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const mode = displayModeOf(mapping);
  const sources = sourcesOf(mapping);
  const setSources = (next: string[]) => onChange({ ...mapping, sourceValues: next, sourceValue: next[0] ?? '' } as ValueMapping);
  const commitDraft = () => {
    const values = draft
      .split(',')
      .map(entry => entry.trim())
      .filter(Boolean);
    if (values.length === 0) return;
    setSources(Array.from(new Set([...sources, ...values])));
    setDraft('');
  };
  const changeMode = (next: 'text' | DisplayMode) => {
    const mapped = { ...mapping } as ValueMapping;
    if (next === 'text' || next === '') {
      delete mapped.customRenderer;
      delete mapped.iconDisplayMode;
    } else if (next === 'badge') {
      mapped.customRenderer = 'badge';
      delete mapped.iconDisplayMode;
    } else {
      mapped.customRenderer = 'icon';
      mapped.iconDisplayMode = next;
    }
    onChange(mapped);
  };
  const icon = mode === 'icon' || mode === 'icon-text';
  const Preview = previewIcon(mapping);

  return (
    <div className="apb-grid-item">
      <div className="apb-grid-item__head">
        <span className="apb-grid-item__title">
          {t('props.columns.mappingN', { defaultValue: 'Mapping #{{n}}', n: index + 1 })}
          {sources.length ? ` · ${sources.join(', ')}` : ''}
        </span>
        <button
          type="button"
          className="apb-props-iconbutton"
          onClick={onRemove}
          aria-label={t('props.aggrid.removeMapping', { defaultValue: 'Remove mapping {{n}}', n: index + 1 })}
        >
          <Trash2 size={14} />
        </button>
      </div>

      <PropField
        label={t('props.renderer.sourceValues', { defaultValue: 'Source values' })}
        hint={sources.length ? undefined : t('props.renderer.noValuesYet', { defaultValue: 'No values added yet' })}
      >
        <input
          type="text"
          value={draft}
          placeholder={t('props.renderer.enterValues', { defaultValue: 'Enter value(s) and press Enter' })}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              commitDraft();
            }
          }}
          onBlur={commitDraft}
        />
      </PropField>
      {sources.length > 0 && (
        <div className="apb-grid-chips">
          {sources.map(source => (
            <span key={source} className="apb-grid-chip">
              {source}
              <button
                type="button"
                aria-label={t('props.aggrid.removeValue', { defaultValue: 'Remove {{value}}', value: source })}
                onClick={() => setSources(sources.filter(entry => entry !== source))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <PropRow cols={2}>
        <PropField label={t('props.renderer.displayValue', { defaultValue: 'Display value' })}>
          <input
            type="text"
            value={mapping.displayValue}
            placeholder={t('props.renderer.displayValuePlaceholder', { defaultValue: 'Enter a display value...' })}
            onChange={e => onChange({ ...mapping, displayValue: e.target.value })}
          />
        </PropField>
        <PropField label={t('props.renderer.textValue', { defaultValue: 'Text value' })}>
          <input
            type="text"
            value={mapping.textValue || ''}
            placeholder={t('props.renderer.textValuePlaceholder', { defaultValue: 'Enter a text value...' })}
            onChange={e => onChange({ ...mapping, textValue: e.target.value })}
          />
        </PropField>
      </PropRow>

      <PropField label={t('props.common.display', { defaultValue: 'Display' })}>
        <select value={mode} onChange={e => changeMode((e.target.value || 'text') as 'text' | DisplayMode)}>
          <option value="">{t('props.common.typeText', { defaultValue: 'Text' })}</option>
          <option value="icon-text">{t('props.renderer.styleIconText', { defaultValue: 'Icon + text' })}</option>
          <option value="icon">{t('props.button.iconOnly', { defaultValue: 'Icon only' })}</option>
          <option value="badge">{t('props.renderer.styleBadge', { defaultValue: 'Badge' })}</option>
        </select>
      </PropField>

      {icon && (
        <>
          <IconField
            label={t('componentProps.menu.icon', { defaultValue: 'Icon' })}
            value={mapping.iconName || ''}
            onChange={name => onChange({ ...mapping, iconName: name, customRenderer: 'icon', iconDisplayMode: mode === 'icon' ? 'icon' : 'icon-text' })}
          />
          <div className="apb-grid-preview" aria-label={t('props.common.preview', { defaultValue: 'Preview' })}>
            <span style={{ background: mapping.backgroundColor || 'transparent', color: mapping.textColor || 'var(--apb-heading)' }}>
              {Preview({ size: 18, color: mapping.iconColor || mapping.textColor || undefined })}
              {mode === 'icon-text' && <span>{mapping.displayValue || t('props.aggrid.sampleText', { defaultValue: 'Sample text' })}</span>}
            </span>
          </div>
          <PropRow cols={3}>
            <ColorField
              label={t('props.common.iconColor', { defaultValue: 'Icon colour' })}
              value={mapping.iconColor || ''}
              fallback="#1f2937"
              onChange={colour => onChange({ ...mapping, iconColor: colour })}
            />
            <ColorField
              label={t('props.common.background', { defaultValue: 'Background' })}
              value={mapping.backgroundColor || ''}
              fallback="#ffffff"
              onChange={colour => onChange({ ...mapping, backgroundColor: colour })}
            />
            <ColorField
              label={t('props.common.textColor', { defaultValue: 'Text colour' })}
              value={mapping.textColor || ''}
              fallback="#16181d"
              onChange={colour => onChange({ ...mapping, textColor: colour })}
            />
          </PropRow>
        </>
      )}

      {mapping.customRenderer === 'badge' && (
        <PropRow cols={2}>
          <ColorField
            label={t('props.renderer.badgeBackground', { defaultValue: 'Badge background' })}
            value={mapping.backgroundColor || mapping.customStyle?.backgroundColor || ''}
            fallback="#e8e9ec"
            onChange={colour => onChange({ ...mapping, backgroundColor: colour, customStyle: { ...(mapping.customStyle || {}), backgroundColor: colour } })}
          />
          <ColorField
            label={t('props.renderer.badgeText', { defaultValue: 'Badge text' })}
            value={mapping.textColor || mapping.customStyle?.color || ''}
            fallback="#16181d"
            onChange={colour => onChange({ ...mapping, textColor: colour, customStyle: { ...(mapping.customStyle || {}), color: colour } })}
          />
        </PropRow>
      )}
    </div>
  );
};

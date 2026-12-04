import { FormatProfilePicker } from '../components/common/FormatProfilePicker';
import { FORMAT_KEYS } from '../utils/formatProfiles';
import { useId } from 'react';
import { JsonListEditor, ListColumn } from '../components/props/list/JsonListEditor';
import { parseJsonList } from '../components/props/list/jsonList';
import { useTranslation } from 'react-i18next';
import { usePageQuery } from '../hooks/usePageData';
import { resolveI18n } from '../utils/textResolve';
import { NumberPrecisionEditor } from '../components/common/NumberPrecisionEditor';
import { inheritFormat } from '../utils/formatProfiles';
import { usePagePresentation } from '../utils/usePagePresentation';

export interface ConfigInput {
  key: string;
  label: string;
  type?: 'field' | 'checkbox' | 'number' | 'select';
  options?: string[];
}
const common: ConfigInput[] = [
  { key: 'field', label: 'Source field', type: 'field' },
  { key: 'label', label: 'Label' }
];
const schemas: Record<string, ConfigInput[]> = {
  fields: [
    ...common,
    { key: 'type', label: 'Value type', type: 'select', options: ['text', 'number', 'timestamp'] },
    { key: 'referencePresentation', label: 'Reference presentation', type: 'select', options: ['', 'compact', 'plain'] },
    { key: 'referenceLabel', label: 'Reference text', type: 'select', options: ['display', 'text', 'source'] },
    { key: 'referenceLookup', label: 'Reference lookup', type: 'select', options: ['source', 'source-or-label'] },
    { key: 'display', label: 'Display', type: 'select', options: ['text', 'badge'] },
    {
      key: 'icon',
      label: 'Icon',
      type: 'select',
      options: ['', 'clock', 'calendar', 'card', 'user', 'store', 'pin', 'info', 'alert', 'check', 'shield', 'chart', 'file']
    },
    { key: 'decimals', label: 'Decimal places', type: 'number' },
    { key: 'mappingListId', label: 'Value mapping list' },
    { key: 'suffixField', label: 'Currency/source suffix field', type: 'field' },
    { key: 'suffixMappingListId', label: 'Suffix mapping list' },
    { key: 'suffixReferenceLabel', label: 'Suffix reference text', type: 'select', options: ['', 'text', 'display'] },
    { key: 'suffixCode', label: 'Use suffix code', type: 'checkbox' },
    { key: 'secondaryField', label: 'Subtitle field', type: 'field' },
    { key: 'width', label: 'Field width (relative)', type: 'number' },
    { key: 'emphasis', label: 'Emphasize value', type: 'checkbox' },
    { key: 'copyable', label: 'Copy value', type: 'checkbox' },
    { key: 'hideLabel', label: 'Hide label visually', type: 'checkbox' },
    { key: 'valueSize', label: 'Font size', type: 'select', options: ['', 'sm', 'md', 'lg', 'custom'] },
    { key: 'fontSizePx', label: 'Font size (px)', type: 'number' },
    { key: 'badgeTone', label: 'Badge color', type: 'select', options: ['neutral', 'blue', 'teal', 'amber'] }
  ],
  roles: [...common, { key: 'color', label: 'Color (#RRGGBB)' }, { key: 'source', label: 'Source description' }],
  milestones: [...common, { key: 'planned', label: 'Planned date', type: 'checkbox' }],
  signals: [
    { key: 'field', label: 'Source field', type: 'field' },
    { key: 'title', label: 'Title (empty: source text)' },
    { key: 'detailField', label: 'Detail field', type: 'field' },
    { key: 'source', label: 'Source description' },
    { key: 'category', label: 'Category' },
    { key: 'icon', label: 'Icon', type: 'select', options: ['info', 'alert', 'check', 'shield', 'pin', 'card', 'store', 'chart'] },
    { key: 'separator', label: 'Text separator (optional)' }
  ]
};

/** Edits the existing JSON contract losslessly, leaving advanced keys intact (rows via the shared JsonListEditor). */
export function RecordConfigEditor({
  value,
  configKey,
  label,
  queryName,
  onChange,
  extraInputs = []
}: {
  value: unknown;
  configKey: string;
  label: string;
  queryName?: string;
  onChange: (value: string) => void;
  extraInputs?: ConfigInput[];
}) {
  const { t } = useTranslation();
  const presentation = usePagePresentation();
  const id = useId();
  const query = usePageQuery(queryName);
  const { rows: entries } = parseJsonList(value);
  const schema = [...(schemas[configKey] || common), ...extraInputs];
  const fields = [
    ...new Set([
      ...query.data.flatMap(row => Object.keys(row || {})),
      ...entries.flatMap(entry => [entry.field, entry.secondaryField, entry.detailField].filter(v => typeof v === 'string' && v))
    ])
  ];
  const sizeOptionLabel: Record<string, string> = {
    '': t('props.common.auto', { defaultValue: 'Auto' }),
    sm: t('props.common.optSmall', { defaultValue: 'Small' }),
    md: t('props.common.optMedium', { defaultValue: 'Medium' }),
    lg: t('props.common.optLarge', { defaultValue: 'Large' }),
    custom: t('props.contentViewTable.custom', { defaultValue: 'Custom' })
  };
  const columns: ListColumn[] = schema.map(spec => ({
    key: spec.key,
    label:
      spec.key === 'valueSize'
        ? t('props.common.fontSize', { defaultValue: 'Font size' })
        : spec.key === 'fontSizePx'
          ? t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })
          : t(`workbench.editor.${spec.key}`, { defaultValue: spec.label }),
    type:
      spec.type === 'field' ? 'field' : spec.type === 'checkbox' ? 'checkbox' : spec.type === 'number' ? 'number' : spec.type === 'select' ? 'select' : 'text',
    options: spec.options?.map(v => ({
      value: v,
      label: spec.key === 'valueSize' ? (sizeOptionLabel[v] ?? v) : v ? t(`workbench.option.${v}`, { defaultValue: v[0].toUpperCase() + v.slice(1) }) : '—'
    })),
    hidden:
      spec.key === 'decimals' && configKey === 'fields'
        ? (entry: Record<string, any>) => inheritFormat(entry, presentation.formatProfiles || {}, true).numberPrecision === 'currency'
        : spec.key === 'fontSizePx' && configKey === 'fields'
          ? (entry: Record<string, any>) => entry.valueSize !== 'custom'
          : undefined
  }));
  const extras =
    configKey !== 'fields'
      ? undefined
      : (entry: Record<string, any>, _index: number, upd: (next: Record<string, any>) => void) => (
          <div className="apb-props-legacy apb-record-extras">
            <FormatProfilePicker
              value={entry.formatProfileId || ''}
              overrides={[...FORMAT_KEYS.filter(key => entry[key] !== undefined), ...(entry.type !== undefined ? ['type'] : [])]}
              onChange={id => {
                const next: Record<string, any> = { ...entry, formatProfileId: id };
                if (id) {
                  FORMAT_KEYS.forEach(key => delete next[key]);
                  delete next.type;
                }
                upd(next);
              }}
              onReset={() => {
                const next: Record<string, any> = { ...entry };
                FORMAT_KEYS.forEach(key => delete next[key]);
                delete next.type;
                upd(next);
              }}
            />
            {inheritFormat(entry, presentation.formatProfiles || {}, true).type === 'number' && (
              <NumberPrecisionEditor
                value={inheritFormat(entry, presentation.formatProfiles || {}, true)}
                fields={fields}
                onChange={patch => upd({ ...entry, ...patch })}
              />
            )}
            <details>
              <summary>{t('workbench.editor.link')}</summary>
              <label>
                {t('workbench.editor.linkPageId')}
                <input
                  type="number"
                  min="1"
                  value={entry.link?.pageId || ''}
                  onChange={e => upd((v => ({ ...v, link: { ...v.link, pageId: e.target.value ? Number(e.target.value) : undefined } }))(entry))}
                />
              </label>
              <label>
                {t('workbench.editor.linkLabel')}
                <input value={entry.link?.label || ''} onChange={e => upd((v => ({ ...v, link: { ...v.link, label: e.target.value } }))(entry))} />
              </label>
              <label>
                {t('editor.linkLabelField', { defaultValue: 'Display field' })}
                <input
                  list={`${id}-fields`}
                  value={entry.link?.labelField || ''}
                  onChange={e => upd((v => ({ ...v, link: { ...v.link, labelField: e.target.value || undefined } }))(entry))}
                />
              </label>
              {Object.entries(entry.link?.params || {}).map(([key, source]) => (
                <div key={key} style={{ display: 'flex', gap: 6 }}>
                  <label>
                    {t('workbench.editor.linkParam')}
                    <input
                      value={key}
                      onChange={e => {
                        const params = { ...entry.link.params };
                        delete params[key];
                        params[e.target.value] = source;
                        upd((v => ({ ...v, link: { ...v.link, params } }))(entry));
                      }}
                    />
                  </label>
                  <label>
                    {t('workbench.editor.field')}
                    <input
                      list={`${id}-fields`}
                      value={String(source)}
                      onChange={e => upd((v => ({ ...v, link: { ...v.link, params: { ...v.link.params, [key]: e.target.value } } }))(entry))}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={(entry.link.requiredParams || []).includes(key)}
                      onChange={e =>
                        upd(
                          (v => ({
                            ...v,
                            link: {
                              ...v.link,
                              requiredParams: e.target.checked
                                ? [...new Set([...(v.link.requiredParams || []), key])]
                                : (v.link.requiredParams || []).filter((p: string) => p !== key)
                            }
                          }))(entry)
                        )
                      }
                    />
                    {t('workbench.editor.linkRequired')}
                  </label>
                  <button
                    onClick={() => {
                      const params = { ...entry.link.params };
                      delete params[key];
                      upd((v => ({ ...v, link: { ...v.link, params } }))(entry));
                    }}
                  >
                    {t('workbench.removeEntry')}
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  upd(
                    (v => ({ ...v, link: { ...v.link, params: { ...v.link?.params, [`param${Object.keys(v.link?.params || {}).length + 1}`]: '' } } }))(entry)
                  )
                }
              >
                {t('workbench.editor.addLinkParam')}
              </button>
            </details>
          </div>
        );
  return (
    <JsonListEditor
      label={label}
      value={value}
      onChange={onChange}
      columns={columns}
      fieldOptions={fields}
      datalistId={`${id}-fields`}
      rowsOpen={configKey !== 'fields'}
      maxRows={configKey === 'roles' ? 8 : configKey === 'milestones' ? 12 : 24}
      newRow={() => ({ field: '', ...(configKey === 'signals' ? { source: '', icon: 'info' } : { label: '' }) })}
      rowTitle={(entry, index) =>
        resolveI18n(entry.label || entry.title || entry.field || `${t('workbench.entry', { defaultValue: 'Entry' })} ${index + 1}`, t)
      }
      renderRowExtras={extras}
    />
  );
}

import React from 'react';
import { useTranslation } from 'react-i18next';
import { FileCode, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, PropField, SpecSection } from '../../components/props';
import { emptyTextField, joinSet } from '../../components/props/fields/specs/analyticsB';

/** Code viewer: a field of the record or fixed content (with placeholders), shown with line numbers. */
export const CodeViewerProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

  const content: FieldItem[] = [
    { key: 'title', label: t('props.codeviewer.header', { defaultValue: 'Header (optional, "t:key" for i18n)' }) },
    {
      key: 'field',
      label: t('props.codeviewer.field', { defaultValue: 'Field holding the code/text (optional)' }),
      placeholder: t('props.codeviewer.fieldPlaceholder', { defaultValue: 'e.g. config_yaml' }),
      hint: t('props.codeviewer.fieldHint', { defaultValue: 'When a field is set it takes precedence over the fixed content.' })
    },
    // The fixed content falls back to the widget text (older widgets kept it there); edits go to properties.code.
    {
      kind: 'custom',
      render: props => (
        <PropField label={t('props.codeviewer.content', { defaultValue: 'Fixed content (with ${field} placeholders)' })}>
          <textarea
            className="apb-prop-code"
            rows={6}
            spellCheck={false}
            value={props.code || component.content || ''}
            onChange={e => set('code', e.target.value)}
          />
        </PropField>
      )
    }
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'language', label: t('props.codeviewer.language', { defaultValue: 'Language (display)' }), placeholder: 'yaml / sql / json' },
        { key: 'fontSize', label: t('props.common.fontSize', { defaultValue: 'Font size' }), placeholder: '12px' }
      ]
    },
    { kind: 'toggle', key: 'showLineNumbers', label: t('props.codeviewer.lineNumbers', { defaultValue: 'Line numbers' }), defaultOn: true },
    { kind: 'toggle', key: 'wrap', label: t('props.codeviewer.wrap', { defaultValue: 'Line wrapping' }) },
    {
      kind: 'row',
      items: [
        { key: 'maxLines', label: t('props.codeviewer.maxLines', { defaultValue: 'Max. lines' }), placeholder: '2000' },
        emptyTextField(t, t('props.codeviewer.emptyPlaceholder', { defaultValue: 'No content' }))
      ]
    }
  ];

  return (
    <>
      <DataSourceSection
        id="codeviewer.data"
        {...card}
        datasets={datasets}
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseSelection', { defaultValue: '-- none (use the selection) --' }),
          pageQuery: t('props.common.pageQueryAsContext', { defaultValue: 'Page query as data context (optional)' }),
          sql: t('props.common.sqlQueryFallbackFirstRow', { defaultValue: 'SQL query (fallback, first row)' }),
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      />
      <SpecSection
        id="codeviewer.fields"
        defaultOpen
        titleSlot
        icon={<FileCode />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        items={content}
        {...card}
        summary={p => p.field || (p.code || component.content ? t('props.codeviewer.summaryFixed', { defaultValue: 'Fixed content' }) : '')}
      />
      <SpecSection
        id="codeviewer.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p =>
          joinSet(
            p.language,
            p.showLineNumbers !== 'false' ? t('props.codeviewer.lineNumbers', { defaultValue: 'Line numbers' }) : '',
            p.wrap === 'true' ? t('props.codeviewer.wrap', { defaultValue: 'Line wrapping' }) : ''
          )
        }
      />
    </>
  );
};

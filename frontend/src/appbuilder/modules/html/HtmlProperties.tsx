import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { Code2 } from 'lucide-react';
import { DataSourceSection, PropField, PropSection, PropTitleSlot } from '../../components/props';

export const HtmlProperties: React.FC<ComponentPropertiesProps> = ({
  component,
  containerId,
  onUpdateComponent
}) => {
  const { t } = useTranslation();
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, {
      properties: { ...component.properties, [key]: value }
    });
  };

  // The tile title lives in `content` and is maintained at the top of the panel under "Title/Text" - only
  // what the HTML tile additionally needs is here. Older tiles have no title and carry the HTML itself in
  // `content` (see HtmlComponent).
  const ownTemplate = component.properties?.html !== undefined;
  const html = ownTemplate ? component.properties?.html : (component.content || '');

  const changeHtml = (next: string) => {
    if (ownTemplate) {
      updateProperty('html', next);
      return;
    }
    onUpdateComponent(component.id, containerId, {
      content: '',
      properties: { ...component.properties, html: next }
    });
  };

  return (
    <>
      <PropSection id="html.content" defaultOpen icon={<Code2 />} title={t('props.panel.content', { defaultValue: 'Content' })}>
        <PropTitleSlot />
        <PropField label={t('props.html.content', {
          defaultValue: 'HTML content (with {{field}} and {{param}} placeholders, "t:key" for i18n)',
          field: '${fieldname}', param: '${param.x}'
        })}>
          <BindingInput multiline rows={8} value={html} onChange={changeHtml}
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 'var(--apb-text-label)' }} />
        </PropField>
        <PropField label={t('props.html.listSeparator', { defaultValue: 'List separator (optional, e.g. " | " for hint lists)' })}>
          <input type="text" value={component.properties?.splitSeparator || ''} placeholder=" | "
            onChange={(e) => updateProperty('splitSeparator', e.target.value)} />
        </PropField>
      </PropSection>
      <DataSourceSection id="html.data" component={component} containerId={containerId} onUpdateComponent={onUpdateComponent}
        pageQuery={false} ownQuery={false} selectionSource
        labels={{ selectionSource: t('props.html.dataSource', { defaultValue: 'Data source (global variable, default: capiscoSelectedRow)' }) }} />
    </>
  );
};

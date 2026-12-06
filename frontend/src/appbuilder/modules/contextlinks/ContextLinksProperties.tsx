import { Link2, MousePointerClick, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropSection } from '../../components/props/PropSection';
import { PropTitleSlot } from '../../components/props/frameContext';
import { resolveI18n } from '../../utils/textResolve';
import { LinkDefinitionEditor } from './LinkDefinitionEditor';

const MAX_LINKS = 8;

/** The stored links as the widget reads them: objects only, at most eight. */
export function readLinks(raw: string | undefined) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter(l => l && typeof l === 'object' && !Array.isArray(l)).slice(0, MAX_LINKS) : [];
  } catch {
    return [];
  }
}

/** Authorized context links: which selection they follow, and the links (label, target page, parameters). */
export function ContextLinksProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const props = p.component.properties || {};
  const links = readLinks(props.links);
  const set = (key: string, value: string) => p.onUpdateComponent(p.component.id, p.containerId, { properties: { ...props, [key]: value } });
  const write = (value: any[]) => set('links', JSON.stringify(value));
  const listenTo = props.listenTo || 'capiscoSelectedRow';
  return (
    <>
      <PropSection
        id="contextlinks.links"
        defaultOpen
        icon={<Link2 />}
        title={t('props.contextlinks.sectionLinks', { defaultValue: 'Links' })}
        summary={
          links
            .map(link => resolveI18n(link.label, t))
            .filter(Boolean)
            .join(', ') || t('props.panel.none', { defaultValue: 'None' })
        }
      >
        <PropTitleSlot />
        {links.map((value, index) => (
          <div key={index} className="apb-list-row" data-open="true">
            <div className="apb-list-row__head">
              <span className="apb-list-row__title">
                <span>{resolveI18n(value.label, t) || `${t('workbench.entry', { defaultValue: 'Entry' })} ${index + 1}`}</span>
              </span>
              <button
                type="button"
                className="apb-props-iconbutton"
                aria-label={t('contextLinks.editor.remove')}
                title={t('contextLinks.editor.remove')}
                onClick={() => write(links.filter((_, i) => i !== index))}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="apb-list-row__body">
              <PropField label={t('contextLinks.editor.linkLabel')}>
                <input type="text" value={value.label || ''} onChange={e => write(links.map((x, i) => (i === index ? { ...x, label: e.target.value } : x)))} />
              </PropField>
              <LinkDefinitionEditor value={value} onChange={v => write(links.map((x, i) => (i === index ? v : x)))} />
            </div>
          </div>
        ))}
        <div className="apb-list-editor__actions">
          <button
            type="button"
            className="apb-prop-button"
            disabled={links.length >= MAX_LINKS}
            onClick={() => write([...links, { label: '', pageId: 0, params: {} }])}
          >
            <Plus size={14} aria-hidden="true" /> {t('contextLinks.editor.addContextLink')}
          </button>
        </div>
      </PropSection>
      <PropSection
        id="contextlinks.selection"
        icon={<MousePointerClick />}
        title={t('contextLinks.editor.selection')}
        summary={[props.selectionComponentId, listenTo, props.followParam && `\${param.${props.followParam}}`].filter(Boolean).join(' · ')}
      >
        <PropField label={t('contextLinks.editor.selectionComponentId')}>
          <input type="text" value={props.selectionComponentId || ''} onChange={e => set('selectionComponentId', e.target.value)} />
        </PropField>
        <PropField label={t('contextLinks.editor.listenTo')}>
          <input type="text" value={listenTo} onChange={e => set('listenTo', e.target.value)} />
        </PropField>
        <PropField label={t('contextLinks.editor.followParam', { defaultValue: 'Or follow page parameter' })}
          hint={t('contextLinks.editor.followParamHint', { defaultValue: 'While this parameter has a value the links read the page parameters, no selection needed' })}>
          <input type="text" value={props.followParam || ''} placeholder="case_id" onChange={e => set('followParam', e.target.value.trim())} />
        </PropField>
      </PropSection>
    </>
  );
}

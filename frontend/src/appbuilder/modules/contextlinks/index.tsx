import './contextLinks.css';
import { useContext, useMemo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentModule, ComponentRenderProps } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { resolveI18n } from '../../utils/textResolve';
import { internalPageLink } from './linkModel';
import { useAuthorizedPages } from './useAuthorizedPages';
import { useFollowedParam } from './useFollowedParam';
import { PageIdentityContext } from '../../hooks/PageIdentityContext';
import { ContextLinksProperties, readLinks } from './ContextLinksProperties';
export function ContextLinksComponent({ component, editMode }: ComponentRenderProps) {
  const { t } = useTranslation();
  const links = useMemo(() => readLinks(component.properties?.links), [component.properties?.links]);
  const { row: selectedRow } = useRecordSource(component, editMode, {});
  const paramRow = useFollowedParam(component.properties?.followParam);
  const row = paramRow ?? selectedRow;
  const pageId = useContext(PageIdentityContext);
  const source = component.properties?.listenTo || 'capiscoSelectedRow';
  const [scope, setScope] = useState<{
    pageId: number | null;
    single: boolean;
  }>({ pageId: null, single: false });
  useEffect(() => {
    const read = () => {
      const w = window as any;
      setScope({
        pageId,
        single:
          pageId !== null &&
          w.capiscoSelectionPageId === pageId &&
          (!component.properties?.selectionComponentId || w.capiscoSelectedRowOwner === component.properties.selectionComponentId) &&
          Array.isArray(w[source + 's']) &&
          w[source + 's'].length === 1
      });
    };
    read();
    document.addEventListener('assistant-context-changed', read);
    document.addEventListener('row-selected', read);
    return () => {
      document.removeEventListener('assistant-context-changed', read);
      document.removeEventListener('row-selected', read);
    };
  }, [component.properties?.selectionComponentId, source, pageId]);
  const allowed = useAuthorizedPages(
    links.map(l => Number(l.pageId)),
    !editMode
  );
  const visible =
    row && (editMode || paramRow || (scope.pageId === pageId && scope.single))
      ? links.map(link => ({ ...link, href: internalPageLink(link, row) })).filter(l => l.href && (editMode || allowed.includes(Number(l.pageId))))
      : [];
  return (
    <section className="apb-record-panel apb-context-links" style={{ padding: 12 }}>
      <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>{resolveI18n(component.content, t) || t('contextLinks.contextTitle')}</h3>
      {visible.length ? (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {visible.map((link, i) => (
            <Link className="apb-summary-link" key={i} to={link.href}>
              {resolveI18n(link.label, t)}
            </Link>
          ))}
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 12 }}>{t('contextLinks.contextEmpty')}</p>
      )}
    </section>
  );
}
export { ContextLinksProperties };
export const ContextLinksModule: ComponentModule = {
  type: 'contextlinks',
  label: 'Authorized context links',
  category: 'Data',
  contentField: { texts: t => ({ label: t('contextLinks.editor.title', { defaultValue: 'Title' }) }) },
  icon: <ExternalLink size={20} />,
  render: p => <ContextLinksComponent {...p} />,
  renderProperties: p => <ContextLinksProperties {...p} />,
  sectionedProperties: true,
  createNew: () => ({
    id: `contextlinks-${Date.now()}`,
    type: 'contextlinks',
    content: 't:contextLinks.contextTitle',
    properties: { listenTo: 'capiscoSelectedRow', links: '[]' }
  })
};

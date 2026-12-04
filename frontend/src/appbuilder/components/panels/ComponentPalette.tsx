import React from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../../../context/ConfirmContext';
import { useAppBuilderStore } from '../../store';
import { PanelLeft, Search, X, GripVertical, Plus } from 'lucide-react';
import { ComponentType } from '../../types';

interface ComponentPaletteProps {
  components: ComponentType[];
  onDragStart: (e: React.DragEvent<HTMLDivElement>, component: ComponentType) => void;
  onDragEnd: () => void;
  onQuickInsert?: (component: ComponentType) => void;
  onMinimize: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  components,
  onDragStart,
  onDragEnd,
  onQuickInsert,
  onMinimize,
  searchQuery,
  setSearchQuery
}) => {
  const { t } = useTranslation();
  const confirm = useConfirm();

  const labelOf = (component: ComponentType): string => t(`palette.type.${component.type}`, { defaultValue: component.label });
  const categoryOf = (category: string): string => t(`palette.category.${category.toLowerCase()}`, { defaultValue: category });

  const needle = searchQuery.toLowerCase();
  const filteredComponents = components.filter(
    component => labelOf(component).toLowerCase().includes(needle) || categoryOf(component.category).toLowerCase().includes(needle)
  );

  const groupedComponents: Record<string, ComponentType[]> = filteredComponents.reduce(
    (acc, component) => {
      if (!acc[component.category]) acc[component.category] = [];
      acc[component.category].push(component);
      return acc;
    },
    {} as Record<string, ComponentType[]>
  );

  const addContainer = useAppBuilderStore((state: any) => state.addContainer);
  const [templates, setTemplates] = React.useState<any[]>([]);

  React.useEffect(() => {
    const load = async () => {
      try {
        const axios = (await import('axios')).default;
        const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
        const resp = await axios.get(`${backendUrl}/api/appbuilder/templates`, { headers: { Authorization: localStorage.getItem('auth_token') || '' } });
        setTemplates(Array.isArray(resp.data) ? resp.data : []);
      } catch {
        /* templates are optional */
      }
    };
    load();
    document.addEventListener('appbuilder-templates-changed', load);
    return () => document.removeEventListener('appbuilder-templates-changed', load);
  }, []);

  const insertTemplate = (template: any) => {
    try {
      const container = JSON.parse(template.containerJson);
      const stamp = Date.now();
      container.id = `container-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
      container.components = (container.components || []).map((c: any, i: number) => ({
        ...c,
        id: `${c.type || 'component'}-${stamp}-${i}`
      }));
      addContainer(container, { pushToHistory: true });
    } catch (e) {
      console.error(t('palette.templateInsertFailed', { defaultValue: 'The template could not be inserted' }), e);
    }
  };

  const deleteTemplate = async (template: any) => {
    if (!(await confirm({ message: t('palette.confirmDeleteTemplate', { defaultValue: 'Delete the template "{{name}}"?', name: template.name }) }))) return;
    try {
      const axios = (await import('axios')).default;
      const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
      await axios.delete(`${backendUrl}/api/appbuilder/templates/${template.id}`, { headers: { Authorization: localStorage.getItem('auth_token') || '' } });
      setTemplates(prev => prev.filter(item => item.id !== template.id));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="component-palette ab-panel">
      <div className="ab-panel-head">
        <h3 className="palette-title">{t('editor.paletteTitle', { defaultValue: 'Components' })}</h3>
        <button
          type="button"
          className="ab-btn ab-btn-icon"
          onClick={onMinimize}
          aria-label={t('common.close', { defaultValue: 'Close' })}
          style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
        >
          <PanelLeft size={14} />
        </button>
      </div>

      <div className="ab-palette-search">
        <Search size={14} className="ab-palette-search-icon" />
        <input
          type="text"
          placeholder={t('editor.paletteSearch', { defaultValue: 'Search components…' })}
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button type="button" className="ab-palette-clear" onClick={() => setSearchQuery('')} aria-label={t('common.clear', { defaultValue: 'Clear' })}>
            <X size={13} />
          </button>
        )}
      </div>

      <div className="ab-panel-body">
        {Object.entries(groupedComponents).map(([category, categoryComponents]) => (
          <div key={category} className="component-category ab-cat">
            <h4 className="category-title ab-cat-head">
              <span>{categoryOf(category)}</span>
              <span className="ab-cat-count">{categoryComponents.length}</span>
            </h4>
            <div className="component-grid ab-widget-list">
              {categoryComponents.map((component, index) => (
                <div
                  key={component.type || index}
                  className="component-item ab-widget-card"
                  draggable
                  onDragStart={e => onDragStart(e, component)}
                  onDragEnd={onDragEnd}
                  onClick={() => onQuickInsert?.(component)}
                  title={t('palette.clickOrDragHint', {
                    defaultValue: 'Click to insert or drag onto canvas'
                  })}
                >
                  <div className="component-icon ab-widget-icon">{component.icon}</div>
                  <div className="component-name ab-widget-name">{labelOf(component)}</div>
                  {onQuickInsert ? <Plus size={13} className="ab-widget-grip" /> : <GripVertical size={13} className="ab-widget-grip" />}
                </div>
              ))}
            </div>
          </div>
        ))}

        {Object.keys(groupedComponents).length === 0 && (
          <div style={{ padding: '20px 8px', textAlign: 'center', color: 'var(--apb-muted)', fontSize: '12px' }}>
            {t('palette.noComponents', { defaultValue: 'No components found' })}
          </div>
        )}

        {templates.length > 0 && (
          <div className="ab-cat" style={{ marginTop: 16 }}>
            <h4 className="ab-cat-head">
              <span>{t('palette.templates', { defaultValue: 'Templates' })}</span>
              <span className="ab-cat-count">{templates.length}</span>
            </h4>
            {templates.map(template => (
              <div key={template.id} className="ab-tpl-card">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 500,
                      color: 'var(--apb-heading)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {template.name}
                  </div>
                  {template.description && <div style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>{template.description}</div>}
                </div>
                <button
                  type="button"
                  className="ab-btn ab-btn-primary"
                  style={{ height: 22, padding: '0 7px', fontSize: '11px' }}
                  onClick={() => insertTemplate(template)}
                  title={t('palette.insertIntoPage', { defaultValue: 'Insert into the page' })}
                >
                  {t('palette.insert', { defaultValue: 'Insert' })}
                </button>
                <button
                  type="button"
                  className="ab-btn"
                  style={{ height: 22, width: 22, padding: 0, fontSize: '11px', color: 'var(--cs-danger)' }}
                  onClick={() => deleteTemplate(template)}
                  title={t('palette.deleteTemplate', { defaultValue: 'Delete the template' })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

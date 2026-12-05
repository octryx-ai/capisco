import React, { useLayoutEffect, useRef, useState } from 'react';
import { Maximize2, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../../../types';
import { getComponentModule } from '../../../modules/registry';
import { useAppBuilderStore } from '../../../store';
import { FrameTitleContext, PropSection, PropsSearchContext, PropsSearchField, usePropsSearch } from '../../props';
import { EventsSection } from './EventsSection';
import { LayoutVisibilitySection } from './LayoutVisibilitySection';
import { MultiSelectionBox, AlignmentMode, BatchResizeProps } from './MultiSelectionBox';
import { PropsHeader, headerName } from './PropsHeader';
import { TitleField } from './TitleField';
import { NotesField, SummaryField } from './SummaryField';
import { displayText } from '../../props/displayText';
import { CrossFilterSection } from '../../../crossfilter/CrossFilterSection';

export interface WidgetPropertiesProps {
  selectedComponent: { component: ContainerComponent; containerId: string };
  multiSelectionCount: number;
  datasets: any[];
  dataSources: any[];
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  onMinimize: () => void;
  canAlignSelection?: boolean;
  alignmentDisabledReason?: string | null;
  onAlignComponents?: (mode: AlignmentMode) => void;
  batchResize?: BatchResizeProps | null;
  /** Opens the full-pane focus editor for this widget (Shift+F). */
  onOpenFocusEditor?: () => void;
}

export type InspectorTab = 'all' | 'data' | 'layout' | 'events';
const TAB_ORDER: InspectorTab[] = ['all', 'data', 'layout', 'events'];

/**
 * Which tab a settings card belongs to, by its stable section id. Every card
 * lands in exactly one tab; whatever is neither layout nor events is "Data"
 * (the widget's own settings), so no setting becomes unreachable.
 */
export const sectionTab = (id: string): Exclude<InspectorTab, 'all'> => {
  const key = id.toLowerCase();
  if (/(^frame\.events$|\.events$|event|click|action|link|drill|interaction|cross|navigat|behaviou?r)/.test(key)) return 'events';
  if (/(^frame\.layout$|layout|appearance|look|colou?rs?|display|style|presentation|placement|size|sticky|visual|theme)/.test(key)) return 'layout';
  return 'data';
};

/**
 * The properties of one widget. Same order for every widget: header and
 * search, the widget's own settings, then the shared blocks collapsed at the
 * end ("Layout & visibility", "Events").
 */
export const WidgetProperties: React.FC<WidgetPropertiesProps> = ({
  selectedComponent, multiSelectionCount, datasets, dataSources, onUpdateContainer, onUpdateComponent,
  onMinimize, canAlignSelection = false, alignmentDisabledReason, onAlignComponents, batchResize, onOpenFocusEditor
}) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore(state => state.containers);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<InspectorTab>('all');
  const bodyRef = useRef<HTMLDivElement>(null);
  const matches = usePropsSearch(bodyRef, query);
  // Tag every top-level card with its tab; the CSS hides the others (a search shows all).
  useLayoutEffect(() => {
    bodyRef.current?.querySelectorAll<HTMLElement>(':scope > [data-prop-section]').forEach(section => {
      section.dataset.inspectorTab = sectionTab(section.dataset.propSection || '');
    });
  });

  const { component } = selectedComponent;
  // Shared controls follow the actual parent layout; modules keep their own settings.
  const parent = containers.find(container => container.id === selectedComponent.containerId
    && container.components.some(child => child.id === component.id))
    || containers.find(container => container.components.some(child => child.id === component.id));
  const containerId = parent?.id || selectedComponent.containerId;
  const module = getComponentModule(component.type);
  const typeLabel = t(`palette.type.${component.type}`, { defaultValue: module?.label || component.type });
  const update = (updates: Partial<ContainerComponent>) => onUpdateComponent(component.id, containerId, updates);
  const rawEvents = (component as any).events;
  const eventCount = Array.isArray(rawEvents) ? rawEvents.length
    : rawEvents && typeof rawEvents === 'object'
      ? Object.values(rawEvents).reduce<number>((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0)
      : 0;
  const tabs: Array<{ id: InspectorTab; label: string; count?: number }> = [
    { id: 'all', label: t('common.all', { defaultValue: 'All' }) },
    { id: 'data', label: t('properties.tabData', { defaultValue: 'Data' }) },
    { id: 'layout', label: t('properties.tabLayout', { defaultValue: 'Layout' }) },
    { id: 'events', label: t('properties.tabEvents', { defaultValue: 'Events' }), count: eventCount }
  ];
  const focusButton = onOpenFocusEditor ? (
    <button type="button" className="apb-props-iconbutton" onClick={onOpenFocusEditor}
      aria-label={t('editor.openFocusEditor', { defaultValue: 'Open Focus Editor' })}
      title={t('editor.openFocusEditorShortcut', { defaultValue: 'Focus Editor (Shift+F)' })}>
      <Maximize2 size={15} aria-hidden="true" />
    </button>
  ) : null;

  const titleField = (
    <>
      <TitleField component={component} options={module?.contentField} onChange={content => update({ content })} />
      {module?.autoSummary && (
        <SummaryField component={component} onChange={on => update({ properties: { ...component.properties, showSummary: on } })} />
      )}
      {(module?.autoSummary || module?.chartNotes) && (
        <NotesField component={component} onChange={on => update({ properties: { ...component.properties, showNotes: on ? undefined : false } })} />
      )}
    </>
  );
  const moduleProperties = module?.renderProperties({ component, containerId, onUpdateComponent, datasets, dataSources });

  return (
    <div className="properties-panel apb-props">
      <div className="apb-props__top">
        <PropsHeader icon={module?.icon} name={headerName(displayText(component.content, t)) || typeLabel} typeLabel={typeLabel}
          id={component.id} actions={focusButton} onMinimize={onMinimize} />
        <PropsSearchField value={query} onChange={setQuery} />
        <div className="pp-tabs" role="tablist" aria-label={t('properties.sections', { defaultValue: 'Inspector sections' })}
          onKeyDown={event => {
            const index = TAB_ORDER.indexOf(tab);
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault();
              const next = TAB_ORDER[(index + (event.key === 'ArrowRight' ? 1 : TAB_ORDER.length - 1)) % TAB_ORDER.length];
              setTab(next);
              (event.currentTarget.querySelector(`#pp-tab-${next}`) as HTMLElement | null)?.focus();
            }
          }}>
          {tabs.map(item => (
            <button key={item.id} id={`pp-tab-${item.id}`} type="button" role="tab" className="pp-tab"
              aria-selected={tab === item.id} aria-controls="pp-tabpanel" tabIndex={tab === item.id ? 0 : -1}
              data-active={tab === item.id || undefined} onClick={() => setTab(item.id)}>
              <span>{item.label}</span>
              {!!item.count && <span className="pp-tab-count">{item.count}</span>}
            </button>
          ))}
        </div>
      </div>
      <PropsSearchContext.Provider value={query}>
        <FrameTitleContext.Provider value={titleField}>
          <div className="apb-props__body" ref={bodyRef} id="pp-tabpanel" role="tabpanel" aria-labelledby={`pp-tab-${tab}`}
            data-inspector-tab={query.trim() ? 'all' : tab}>
            <MultiSelectionBox count={multiSelectionCount} canAlign={canAlignSelection}
              disabledReason={alignmentDisabledReason} onAlign={onAlignComponents} batchResize={batchResize} />
            {module?.sectionedProperties ? moduleProperties : (
              <PropSection id={`${component.type}.settings`} defaultOpen icon={<SlidersHorizontal />}
                title={t('properties.panel.settings', { defaultValue: 'Settings' })}
                summary={headerName(displayText(component.content, t))}>
                {titleField}
                {moduleProperties && <div data-props-legacy className="apb-props-legacy">{moduleProperties}</div>}
              </PropSection>
            )}
            <CrossFilterSection component={component} containerId={containerId} onUpdateComponent={onUpdateComponent} />
            <LayoutVisibilitySection component={component} parent={parent} update={update} onUpdateContainer={onUpdateContainer} />
            {module && <EventsSection component={component} module={module} onUpdateEvents={events => update({ events })} />}
            {matches === 0 && (
              <p className="apb-props-empty-search" role="status">
                {t('props.panel.noMatch', { defaultValue: 'No setting matches "{{query}}".', query: query.trim(), interpolation: { escapeValue: false } })}
              </p>
            )}
          </div>
        </FrameTitleContext.Provider>
      </PropsSearchContext.Provider>
    </div>
  );
};

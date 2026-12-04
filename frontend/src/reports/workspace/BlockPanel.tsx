import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import type { Container, ContainerComponent } from '../../appbuilder/types';
import { useAppBuilderStore } from '../../appbuilder/store';
import { getComponentModule } from '../../appbuilder/modules/registry';
import { WidgetProperties } from '../../appbuilder/components/panels/properties/WidgetProperties';
import type { PrintOptions } from '../model/types';
import { CHART_WIDGET_TYPES, DEFAULT_CHART_HEIGHT_PX, TABLE_TYPES, fixedHeightPx, printOf, widget } from '../blocks/registry';
import { mmToPx, pxToMm } from '../model/paper';

interface Props {
  container: Container;
  component?: ContainerComponent;
  datasets: any[];
  dataSources: any[];
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** "Block": tools, print behaviour, print height, chart type - then the App Builder's own settings (Chart-Builder included). */
export const BlockPanel: React.FC<Props> = ({
  container,
  component,
  datasets,
  dataSources,
  onUpdateComponent,
  onUpdateContainer,
  onMove,
  onDuplicate,
  onDelete
}) => {
  const { t } = useTranslation();
  const queryNames = Object.keys(useAppBuilderStore(s => s.pageQueries) || {});
  const target = component || container;
  const print = printOf(target as any);
  const setPrint = (patch: Partial<PrintOptions>) => {
    const next: PrintOptions = { ...print, ...patch };
    Object.keys(next).forEach(k => {
      if ((next as any)[k] === undefined) delete (next as any)[k];
    });
    if (component) onUpdateComponent(component.id, container.id, { print: next } as any);
    else onUpdateContainer(container.id, { print: next } as any);
  };
  const tools = (
    <div className="rb-blocktools" role="toolbar" aria-label={t('reports.block.tools', { defaultValue: 'Block' })}>
      <button
        type="button"
        className="rb-btn rb-btn--icon"
        onClick={() => onMove(-1)}
        aria-label={t('reports.block.moveUp', { defaultValue: 'Move up' })}
        title="Alt+↑"
      >
        <ArrowUp size={13} />
      </button>
      <button
        type="button"
        className="rb-btn rb-btn--icon"
        onClick={() => onMove(1)}
        aria-label={t('reports.block.moveDown', { defaultValue: 'Move down' })}
        title="Alt+↓"
      >
        <ArrowDown size={13} />
      </button>
      <button type="button" className="rb-btn rb-btn--icon" onClick={onDuplicate} aria-label={t('reports.block.duplicate', { defaultValue: 'Duplicate' })}>
        <Copy size={13} />
      </button>
      <button
        type="button"
        className="rb-btn rb-btn--icon rb-btn--danger"
        onClick={onDelete}
        aria-label={t('reports.block.delete', { defaultValue: 'Delete' })}
        title="Entf"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );

  const printSection = (
    <>
      <span className="rb-lbl">{t('reports.block.print', { defaultValue: 'In print' })}</span>
      <label className="rb-check">
        <input type="checkbox" checked={print.breakBefore === 'page'} onChange={e => setPrint({ breakBefore: e.target.checked ? 'page' : undefined })} />
        {t('reports.block.breakBefore', { defaultValue: 'New page before' })}
      </label>
      <label className="rb-check">
        <input type="checkbox" checked={print.breakAfter === 'page'} onChange={e => setPrint({ breakAfter: e.target.checked ? 'page' : undefined })} />
        {t('reports.block.breakAfter', { defaultValue: 'New page after' })}
      </label>
      <label className="rb-row">
        <span>{t('reports.block.avoidSplit', { defaultValue: 'Split at page end' })}</span>
        <select
          value={print.avoidSplit === true ? 'never' : print.avoidSplit === false ? 'allow' : ''}
          onChange={e => setPrint({ avoidSplit: e.target.value === 'never' ? true : e.target.value === 'allow' ? false : undefined })}
        >
          <option value="">{t('reports.block.splitDefault', { defaultValue: 'as the report says' })}</option>
          <option value="never">{t('reports.block.splitNever', { defaultValue: 'never' })}</option>
          <option value="allow">{t('reports.block.splitAllow', { defaultValue: 'allowed' })}</option>
        </select>
      </label>
      <label className="rb-check">
        <input
          type="checkbox"
          checked={print.hide === true}
          onChange={e => setPrint({ hide: e.target.checked ? true : undefined, ...(e.target.checked ? { showOnlyInPrint: undefined } : {}) })}
        />
        {t('reports.block.hide', { defaultValue: 'Only on screen, not in print' })}
      </label>
      <label className="rb-check">
        <input
          type="checkbox"
          checked={print.showOnlyInPrint === true}
          onChange={e => setPrint({ showOnlyInPrint: e.target.checked ? true : undefined, ...(e.target.checked ? { hide: undefined } : {}) })}
        />
        {t('reports.block.printOnlyLabel', { defaultValue: 'Only in print' })}
      </label>
      {component?.type === 'heading' && (
        <label className="rb-check">
          <input type="checkbox" checked={print.toc !== false} onChange={e => setPrint({ toc: e.target.checked ? undefined : false })} />
          {t('reports.block.inToc', { defaultValue: 'In the table of contents' })}
        </label>
      )}
    </>
  );

  if (!component) {
    // a section (columns container)
    return (
      <div className="rb-field" style={{ gap: 8 }}>
        <span className="rb-lbl">{t('reports.block.section', { defaultValue: 'Section / columns' })}</span>
        {tools}
        <label className="rb-row">
          <span>{t('reports.block.columns', { defaultValue: 'Columns' })}</span>
          <select value={Number(container.columnCount) || 2} onChange={e => onUpdateContainer(container.id, { columnCount: Number(e.target.value) })}>
            {[1, 2, 3, 4].map(n => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span className="rb-hint">
          {t('reports.block.sectionHint', {
            defaultValue: 'Select the section, then add blocks from the left: they land in its columns. A section never splits across pages.'
          })}
        </span>
        {printSection}
      </div>
    );
  }

  const isChart = CHART_WIDGET_TYPES.includes(component.type) || component.type === 'pivot';
  const heightPx = fixedHeightPx(component);
  const isTable = TABLE_TYPES.includes(component.type);
  const changeType = (type: string) => {
    const fresh = widget(type, component.content);
    onUpdateComponent(component.id, container.id, {
      type,
      properties: { ...fresh.properties, queryName: component.properties?.queryName || '' }
    });
  };

  return (
    <div className="rb-field" style={{ gap: 8 }}>
      {tools}
      {component.type === 'toc' && (
        <>
          <label className="rb-field">
            <span>{t('reports.block.tocTitle', { defaultValue: 'Title' })}</span>
            <input
              type="text"
              value={component.properties?.title || ''}
              placeholder={t('report.toc.title', { defaultValue: 'Contents' })}
              onChange={e => onUpdateComponent(component.id, container.id, { properties: { ...component.properties, title: e.target.value } })}
            />
          </label>
          <label className="rb-row">
            <span>{t('reports.page.tocDepth', { defaultValue: 'Heading levels' })}</span>
            <select
              value={Number(component.properties?.depth) || 0}
              onChange={e =>
                onUpdateComponent(component.id, container.id, { properties: { ...component.properties, depth: Number(e.target.value) || undefined } })
              }
            >
              <option value={0}>{t('reports.block.tocDepthReport', { defaultValue: 'as the report says' })}</option>
              {[1, 2, 3].map(n => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {component.type === 'pagebreak' && (
        <span className="rb-hint">{t('reports.block.pageBreakHint', { defaultValue: 'Everything after this block starts on a new page.' })}</span>
      )}
      {isChart && (
        <>
          <label className="rb-row">
            <span>{t('reports.block.chartType', { defaultValue: 'Chart type' })}</span>
            <select value={component.type} onChange={e => changeType(e.target.value)}>
              {[...CHART_WIDGET_TYPES, 'pivot']
                .filter(type => getComponentModule(type))
                .map(type => (
                  <option key={type} value={type}>
                    {t(`palette.type.${type}`, { defaultValue: getComponentModule(type)?.label || type })}
                  </option>
                ))}
            </select>
          </label>
          <label className="rb-row">
            <span>{t('reports.block.heightMm', { defaultValue: 'Height in print (mm)' })}</span>
            <input
              type="number"
              min={15}
              max={400}
              style={{ width: 80 }}
              value={Math.round(pxToMm(heightPx || DEFAULT_CHART_HEIGHT_PX))}
              onChange={e =>
                onUpdateComponent(component.id, container.id, {
                  flowHeight: Math.round(mmToPx(Math.min(400, Math.max(15, Number(e.target.value) || 70))))
                } as any)
              }
            />
          </label>
        </>
      )}
      {isTable && (
        <label className="rb-row">
          <span>{t('reports.block.tableQuery', { defaultValue: 'Page query' })}</span>
          <select
            value={component.properties?.queryName || ''}
            onChange={e => onUpdateComponent(component.id, container.id, { properties: { ...component.properties, queryName: e.target.value } })}
          >
            <option value="">{t('reports.block.chooseQuery', { defaultValue: 'choose...' })}</option>
            {queryNames.map(n => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {printSection}
      {!['pagebreak', 'toc'].includes(component.type) && getComponentModule(component.type) && (
        <div className="rb-props-host">
          <WidgetProperties
            selectedComponent={{ component, containerId: container.id }}
            multiSelectionCount={0}
            datasets={datasets}
            dataSources={dataSources}
            onUpdateContainer={onUpdateContainer}
            onUpdateComponent={onUpdateComponent}
            onMinimize={() => {
              /* the report keeps its properties open */
            }}
          />
        </div>
      )}
    </div>
  );
};

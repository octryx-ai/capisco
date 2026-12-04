import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, X } from 'lucide-react';
import { DialogShell } from '../../../components/ui';
import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import { getComponentModule } from '../../modules/registry';
import { resolveI18n } from '../../utils/textResolve';
import { BoundRender } from '../canvas/BoundRender';
import { FlowHeightProvider } from '../canvas/flowSizing';
import { RowsGrid } from '../chartbuilder/RowsGrid';
import { downloadCsv, downloadXlsx } from '../../viz/chartExport';
import '../chartbuilder/chartBuilder.css';
import './tiles.css';

/** The tile's name as people read it: its title, else its type. */
export const useTileName = () => {
  const { t } = useTranslation();
  return (component: ContainerComponent): string => {
    const title = resolveI18n(String(component.content || component.properties?.title || component.properties?.label || '').trim(), t);
    return title || t(`palette.type.${component.type}`, { defaultValue: getComponentModule(component.type)?.label || component.type });
  };
};

const Head: React.FC<{ id: string; title: string; onClose: () => void; children?: React.ReactNode }> = ({ id, title, onClose, children }) => {
  const { t } = useTranslation();
  return (
    <div className="apb-tile-dialog__head">
      <h2 id={id} className="apb-tile-dialog__title" title={title}>
        {title}
      </h2>
      <div className="apb-tile-dialog__actions">
        {children}
        <button type="button" className="apb-cb-iconbtn" onClick={onClose} aria-label={t('editor.close', { defaultValue: 'Close' })}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

/** "View large": the tile alone, as big as the window allows - the page's own data, nothing to change. */
export const TileLargeDialog: React.FC<{ component: ContainerComponent; containerId: string; onClose: () => void }> = ({ component, containerId, onClose }) => {
  const name = useTileName();
  const module = getComponentModule(component.type);
  const frame = useRef<HTMLDivElement>(null);
  const height = Math.max(320, Math.min(900, Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.72)));
  // charts draw at their configured height - here at the height of the window
  const large = useMemo<ContainerComponent>(
    () => ({
      ...component,
      properties: {
        ...(component.properties || {}),
        ...(component.type === 'chart' || component.properties?.chartHeight ? { chartHeight: String(height - 24) } : {})
      }
    }),
    [component, height]
  );
  return (
    <DialogShell open onClose={onClose} width="min(1400px, 96vw)" labelledBy="apb-tile-large-title">
      <div className="apb-tile-dialog">
        <Head id="apb-tile-large-title" title={name(component)} onClose={onClose} />
        <FlowHeightProvider value={{ ref: frame, fixed: true }}>
          <div ref={frame} className="apb-tile-dialog__large" data-tile-large={component.id} style={{ height }}>
            {module ? <BoundRender module={module} rprops={{ component: large, editMode: false, containerId, onClick: () => {} } as any} /> : null}
          </div>
        </FlowHeightProvider>
      </div>
    </DialogShell>
  );
};

/** "Show data": the rows the tile reads (its page query) as a table, with CSV and Excel export. */
export const TileDataDialog: React.FC<{ component: ContainerComponent; onClose: () => void }> = ({ component, onClose }) => {
  const { t } = useTranslation();
  const name = useTileName();
  const queryName = String(component.properties?.queryName || '').trim();
  const state = useAppBuilderStore(s => (queryName ? s.queryStates?.[queryName] : undefined));
  const defined = useAppBuilderStore(s => !!(queryName && s.pageQueries?.[queryName]));
  const [asked, setAsked] = useState(false);
  // a lazy query nobody has opened yet: read it now
  useEffect(() => {
    if (!queryName || !defined || asked || state?.lastRun || state?.isLoading) return;
    setAsked(true);
    void useAppBuilderStore.getState().runPageQuery(queryName);
  }, [queryName, defined, asked, state?.lastRun, state?.isLoading]);
  const rows: Array<Record<string, unknown>> = Array.isArray(state?.data) ? state!.data : [];
  // a chart answer names its columns (label of the measure, the field); other rows show their keys
  const chartColumns = (state as any)?.chart?.columns as Array<{ name: string; label?: string }> | undefined;
  const columns = useMemo(
    () => Object.keys(rows[0] || {}).map(key => ({ key, label: chartColumns?.find(c => c.name === key)?.label || key })),
    [rows, chartColumns]
  );
  const title = name(component);
  return (
    <DialogShell open onClose={onClose} width="min(1200px, 96vw)" labelledBy="apb-tile-data-title">
      <div className="apb-tile-dialog">
        <Head id="apb-tile-data-title" title={t('tiles.data.title', { defaultValue: 'Data: {{name}}', name: title })} onClose={onClose}>
          <button type="button" className="apb-cb-btn" disabled={!rows.length} onClick={() => downloadCsv(columns, rows, title)}>
            <Download size={14} aria-hidden="true" /> CSV
          </button>
          <button
            type="button"
            className="apb-cb-btn"
            disabled={!rows.length}
            onClick={() => {
              void downloadXlsx(columns, rows, title);
            }}
          >
            <Download size={14} aria-hidden="true" /> Excel
          </button>
        </Head>
        {!queryName || !defined ? (
          <p className="apb-tile-dialog__muted">{t('tiles.data.none', { defaultValue: 'This tile reads no page query - there are no rows to show.' })}</p>
        ) : state?.error ? (
          <p className="apb-cb-error" role="alert">
            {String(state.error)}
          </p>
        ) : state?.isLoading && !rows.length ? (
          <p className="apb-tile-dialog__muted" aria-live="polite">
            {t('tiles.data.loading', { defaultValue: 'Reading the rows …' })}
          </p>
        ) : rows.length ? (
          <>
            <p className="apb-tile-dialog__muted">
              {t('tiles.data.count', { defaultValue: '{{count}} rows, as the tile reads them now.', count: rows.length })}
            </p>
            <RowsGrid rows={rows} columns={columns.map(c => ({ name: c.key, label: c.label }))} height="min(60vh, 560px)" label={title} />
          </>
        ) : (
          <p className="apb-tile-dialog__muted">{t('tiles.data.empty', { defaultValue: 'The query returned no rows.' })}</p>
        )}
      </div>
    </DialogShell>
  );
};

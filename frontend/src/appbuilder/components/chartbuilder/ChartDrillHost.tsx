import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { DialogShell } from '../../../components/ui/DialogShell';
import { CHART_POINT_EVENT, drillable, drillRows } from '../../chartquery/drill';
import type { ChartPointDetail, DrillAnswer } from '../../chartquery/drill';
import { RowsGrid } from './RowsGrid';
import './chartBuilder.css';

interface Open {
  detail: ChartPointDetail;
  state: 'loading' | 'done' | 'error';
  answer?: DrillAnswer;
  error?: string;
}

const describe = (detail: ChartPointDetail): string => {
  const parts: string[] = [];
  const x = detail.point?.x;
  if (x !== undefined && x !== null && x !== '') parts.push(String(x).replace('T00:00:00', '').replace('T', ' '));
  for (const [key, value] of Object.entries(detail.point?.groups || {})) parts.push(`${key} = ${String(value)}`);
  return parts.join(' · ');
};

/**
 * Shows the rows behind a clicked chart point (renderer intent 'drill') in a window over the page, as the server's
 * masked, tenant-filtered drill answer. Mounted once per page; clicks on non-chart queries are ignored.
 */
export const ChartDrillHost: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open | null>(null);
  const controller = useRef<AbortController | null>(null);

  const run = useCallback((detail: ChartPointDetail) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setOpen({ detail, state: 'loading' });
    drillRows(detail.queryName as string, detail.point || {}, abort.signal)
      .then(answer => {
        if (!abort.signal.aborted) setOpen({ detail, state: 'done', answer });
      })
      .catch(error => {
        if (abort.signal.aborted || error?.name === 'AbortError') return;
        setOpen({ detail, state: 'error', error: error instanceof Error ? error.message : String(error) });
      });
  }, []);

  useEffect(() => {
    const onPoint = (event: Event) => {
      const detail = (event as CustomEvent<ChartPointDetail>).detail;
      if (!detail || detail.intent !== 'drill' || !drillable(detail.queryName)) return;
      // a click on the client-side "Other" bundle has no single series to drill into
      if (detail.series?.key === '__other__') return;
      run(detail);
    };
    document.addEventListener(CHART_POINT_EVENT, onPoint);
    return () => {
      document.removeEventListener(CHART_POINT_EVENT, onPoint);
      controller.current?.abort();
    };
  }, [run]);

  const close = () => {
    controller.current?.abort();
    setOpen(null);
  };
  if (!open) return null;
  const point = describe(open.detail);
  return (
    <DialogShell open onClose={close} width="64rem" labelledBy="apb-cb-drill-title">
      <div className="apb-cb-drill">
        <header className="apb-cb-drill__head">
          <div>
            <h2 id="apb-cb-drill-title" className="apb-cb-drill__title">
              {t('chartBuilder.drill.title', { defaultValue: 'Rows behind this point' })}
            </h2>
            {point && (
              <p className="apb-cb-muted">
                {point}
                {open.detail.series?.label &&
                !Object.values(open.detail.point?.groups || {})
                  .map(String)
                  .includes(open.detail.series.label)
                  ? ` · ${open.detail.series.label}`
                  : ''}
              </p>
            )}
          </div>
          <button type="button" className="apb-cb-iconbtn" onClick={close} aria-label={t('chartBuilder.close', { defaultValue: 'Close' })}>
            <X size={16} />
          </button>
        </header>
        {open.state === 'loading' && (
          <p className="apb-cb-muted" role="status">
            {t('chartBuilder.drill.loading', { defaultValue: 'Loading rows…' })}
          </p>
        )}
        {open.state === 'error' && (
          <p className="apb-cb-error" role="alert">
            {open.error}
          </p>
        )}
        {open.state === 'done' &&
          open.answer &&
          (open.answer.rows.length === 0 ? (
            <p className="apb-cb-muted" role="status">
              {t('chartBuilder.drill.empty', { defaultValue: 'No rows behind this point.' })}
            </p>
          ) : (
            <>
              <p className="apb-cb-muted">{t('chartBuilder.drill.count', { defaultValue: '{{n}} rows, newest first', n: open.answer.rows.length })}</p>
              <RowsGrid
                rows={open.answer.rows}
                columns={open.answer.columns}
                height={420}
                label={t('chartBuilder.drill.title', { defaultValue: 'Rows behind this point' })}
              />
            </>
          ))}
      </div>
    </DialogShell>
  );
};

export default ChartDrillHost;

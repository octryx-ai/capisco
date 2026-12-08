import React from 'react';
import { useTranslation } from 'react-i18next';
import { MousePointerClick, Activity } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, SpecSection, type FieldItem } from '../../components/props';
import { RANGES } from './logModel';
import { useTelemetryQueries } from './telemetryProps';

/** Trace view settings: the telemetry.traces page query, a fixed trace, range, log link and span actions. */
export function TraceViewProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const card = { component: p.component, containerId: p.containerId, onUpdateComponent: p.onUpdateComponent };
  const view: FieldItem[] = [
    { key: 'traceId', placeholder: '{{params.trace}}', label: t('props.traceview.traceId', { defaultValue: 'Show this trace (optional)' }),
      hint: t('props.traceview.traceIdHint', { defaultValue: 'Empty: a list of traces; a click opens one.' }) },
    {
      kind: 'row', items: [
        { kind: 'select', key: 'defaultRange', fallback: '-1h', label: t('props.traceview.defaultRange', { defaultValue: 'Range' }),
          options: RANGES.map((r) => ({ value: r.key, label: t(`widget.telemetry.range${r.key}`, { defaultValue: r.label }) })) },
        { kind: 'number', key: 'limit', placeholder: '300', label: t('props.traceview.limit', { defaultValue: 'Traces' }) }
      ]
    },
    { key: 'initialSearch', placeholder: 'status:Error duration>500ms', label: t('props.traceview.initialSearch', { defaultValue: 'Start with search (optional)' }) }
  ];
  const logQueries = useTelemetryQueries('telemetry.logs', t('props.traceview.noLogQuery', { defaultValue: 'No logs next to the trace' }));
  const act: FieldItem[] = [
    { kind: 'select', key: 'logQueryName', fallback: '', options: logQueries,
      label: t('props.traceview.logQueryName', { defaultValue: 'Logs of a trace from (page query of telemetry.logs)' }) },
    { key: 'logLink', placeholder: '/app/ops/logs?trace={trace_id}',
      label: t('props.traceview.logLink', { defaultValue: 'Logs of a span at (page link with {trace_id}, {span_id})' }) },
    {
      kind: 'code', key: 'spanActions', rows: 4,
      placeholder: '[{"label":"Open incident","workflow":{"workflowName":"Open incident"}}]',
      label: t('props.traceview.spanActions', { defaultValue: 'Actions on a span (JSON)' }),
      hint: t('props.traceview.spanActionsHint', { defaultValue: 'Each action starts a workflow with the span as selectedRow, like a page button.' })
    }
  ];
  return (
    <>
      <DataSourceSection id="traceview.data" {...card} datasets={p.datasets} ownQuery={false}
        labels={{ pageQueryHint: t('props.traceview.queryHint', { defaultValue: 'A page query of the provider telemetry.traces; it names the source.' }) }} />
      <SpecSection id="traceview.view" defaultOpen titleSlot icon={<Activity />} title={t('props.traceview.section', { defaultValue: 'Traces' })}
        items={view} {...card} summary={(v) => (v.traceId ? String(v.traceId) : v.defaultRange || '-1h')} />
      <SpecSection id="traceview.actions" icon={<MousePointerClick />} title={t('props.traceview.actions', { defaultValue: 'Actions' })}
        items={act} {...card} summary={(v) => (v.spanActions ? t('props.common.on', { defaultValue: 'on' }) : '-')} />
    </>
  );
}

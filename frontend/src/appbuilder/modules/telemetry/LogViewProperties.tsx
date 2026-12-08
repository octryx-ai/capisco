import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter, MousePointerClick } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, SpecSection, type FieldItem } from '../../components/props';
import { RANGES } from './logModel';
import { useTelemetryQueries } from './telemetryProps';

/** Log view settings: the telemetry.logs page query, facets, range, live interval, trace link and line actions. */
export function LogViewProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const card = { component: p.component, containerId: p.containerId, onUpdateComponent: p.onUpdateComponent };
  const view: FieldItem[] = [
    { key: 'facetFields', placeholder: 'severity,service,host,attr.http.route',
      label: t('props.logview.facetFields', { defaultValue: 'Facets (fields, comma-separated)' }),
      hint: t('props.logview.facetFieldsHint', { defaultValue: 'severity, service, host, attr.<key> or resource.<key>; empty = no facet panel.' }) },
    {
      kind: 'row', items: [
        { kind: 'select', key: 'defaultRange', fallback: '-1h', label: t('props.logview.defaultRange', { defaultValue: 'Range' }),
          options: RANGES.map((r) => ({ value: r.key, label: t(`widget.telemetry.range${r.key}`, { defaultValue: r.label }) })) },
        { kind: 'number', key: 'limit', placeholder: '300', label: t('props.logview.limit', { defaultValue: 'Lines' }) }
      ]
    },
    { kind: 'number', key: 'liveSeconds', placeholder: '5', label: t('props.logview.liveSeconds', { defaultValue: 'Live: reload every (seconds)' }) },
    { key: 'initialSearch', placeholder: 'timeout', label: t('props.logview.initialSearch', { defaultValue: 'Start with search (optional)' }) },
    { kind: 'code', key: 'initialFilters', rows: 2, placeholder: '{"severity":["ERROR","WARN"]}',
      label: t('props.logview.initialFilters', { defaultValue: 'Start with filters (JSON, optional)' }) },
    { key: 'traceId', placeholder: '{{params.trace}}', label: t('props.logview.traceId', { defaultValue: 'Only this trace (optional)' }) },
    { key: 'columns', placeholder: 'attr.http.route,host', label: t('props.logview.columns', { defaultValue: 'Extra columns (comma-separated)' }) },
    { kind: 'row', items: [
      { kind: 'toggle', key: 'showHistogram', boolean: true, defaultOn: true, label: t('props.logview.showHistogram', { defaultValue: 'Volume chart' }) },
      { kind: 'toggle', key: 'showFacets', boolean: true, defaultOn: true, label: t('props.logview.showFacets', { defaultValue: 'Facets' }) }
    ] }
  ];
  const traceQueries = useTelemetryQueries('telemetry.traces', t('props.logview.noTraceQuery', { defaultValue: 'No trace in the side window' }));
  const act: FieldItem[] = [
    { kind: 'select', key: 'traceQueryName', fallback: '', options: traceQueries,
      label: t('props.logview.traceQueryName', { defaultValue: 'Trace of a line from (page query of telemetry.traces)' }) },
    { key: 'traceLink', placeholder: '/app/ops/trace?trace={trace_id}',
      label: t('props.logview.traceLink', { defaultValue: 'Open trace at (page link with {trace_id})' }) },
    {
      kind: 'code', key: 'lineActions', rows: 4,
      placeholder: '[{"label":"Open incident","workflow":{"workflowName":"Open incident"}}]',
      label: t('props.logview.lineActions', { defaultValue: 'Actions on a line (JSON)' }),
      hint: t('props.logview.lineActionsHint', { defaultValue: 'Each action starts a workflow with the line as selectedRow, like a page button.' })
    }
  ];
  return (
    <>
      <DataSourceSection id="logview.data" {...card} datasets={p.datasets} ownQuery={false}
        labels={{ pageQueryHint: t('props.logview.queryHint', { defaultValue: 'A page query of the provider telemetry.logs; it names the source.' }) }} />
      <SpecSection id="logview.view" defaultOpen titleSlot icon={<ListFilter />} title={t('props.logview.section', { defaultValue: 'Search and facets' })}
        items={view} {...card} summary={(v) => [v.defaultRange || '-1h', v.facetFields || 'severity,service,host'].join(' · ')} />
      <SpecSection id="logview.actions" icon={<MousePointerClick />} title={t('props.logview.actions', { defaultValue: 'Actions' })}
        items={act} {...card} summary={(v) => (v.lineActions ? t('props.common.on', { defaultValue: 'on' }) : '-')} />
    </>
  );
}

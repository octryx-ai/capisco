import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Radar, Square } from 'lucide-react';
import { CxButton } from '../../ui';
import type { OntologyApi } from './ontologyApi';
import type { DetectionJob, DetectionSource } from './ontologyTypes';

interface DetectionPanelProps {
  api: OntologyApi;
  workspace: string;
  admin: boolean;
  job: DetectionJob | null;
  busy: boolean;
  onDetect: (dataSourceId: number) => void;
  onCancel: () => void;
}

/** One row: the data source, its sampling (administrators change it), Detect or Cancel, and the run's state. */
export const DetectionPanel: React.FC<DetectionPanelProps> = ({ api, workspace, admin, job, busy, onDetect, onCancel }) => {
  const { t } = useTranslation();
  const [sources, setSources] = useState<DetectionSource[]>([]);
  const [sourceId, setSourceId] = useState<number | null>(null);
  const source = sources.find(s => s.id === sourceId) || null;

  useEffect(() => {
    api
      .sources(workspace)
      .then(list => {
        setSources(list);
        setSourceId(list[0]?.id ?? null);
      })
      .catch(() => setSources([]));
  }, [api, workspace]);

  const updateSource = (patch: Partial<DetectionSource>) => {
    if (!source) return;
    const next = { ...source, ...patch };
    setSources(list => list.map(s => (s.id === next.id ? next : s)));
    api.saveSourceSettings(next.id, next.overlapCheck, next.sampleSize).catch(() => undefined);
  };

  const running = job?.state === 'RUNNING';
  return (
    <section className="ont-detect" aria-label={t('ontology.detection.title', { defaultValue: 'Detection' })}>
      <select aria-label={t('ontology.detection.source', { defaultValue: 'Data source' })} value={sourceId ?? ''}
        onChange={e => setSourceId(Number(e.target.value))} disabled={running || sources.length === 0}>
        {sources.length === 0 && <option value="">{t('ontology.detection.noSource', { defaultValue: 'No data source assigned' })}</option>}
        {sources.map(s => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <label className="ont-check" title={t('ontology.detection.overlap', { defaultValue: 'Sample values' })}>
        <input type="checkbox" checked={source?.overlapCheck ?? true} disabled={!admin || !source || running}
          onChange={e => updateSource({ overlapCheck: e.target.checked })} />
        {t('ontology.detection.overlap', { defaultValue: 'Sample values' })}
      </label>
      <input className="ont-detect__sample" type="number" min={100} max={100000} step={100} value={source?.sampleSize ?? 10000}
        aria-label={t('ontology.detection.sample', { defaultValue: 'Sample size' })}
        disabled={!admin || !source || running || !source.overlapCheck}
        onChange={e => updateSource({ sampleSize: Number(e.target.value) || 10000 })} />
      {running ? (
        <CxButton kind="default" size="sm" onClick={onCancel}>
          <Square className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
          {t('ontology.detection.cancel', { defaultValue: 'Cancel detection' })}
        </CxButton>
      ) : (
        <CxButton kind="default" size="sm" disabled={!source || busy} onClick={() => source && onDetect(source.id)}>
          <Radar className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
          {t('ontology.detection.start', { defaultValue: 'Detect' })}
        </CxButton>
      )}
      {job && (
        <span className={`ont-job ont-job--${job.state.toLowerCase()}`} role="status">
          {job.state === 'RUNNING'
            ? t('ontology.detection.running', { defaultValue: 'Detecting on {{source}}: {{phase}}, {{queries}} queries', source: job.dataSourceName, phase: job.phase, queries: job.queries })
            : job.state === 'DONE'
              ? t('ontology.detection.doneShort', {
                  defaultValue: '{{source}}: {{tables}} tables · new {{types}} types, {{relations}} relations, {{taxonomies}} taxonomies, {{links}} is-a, {{events}} events',
                  source: job.dataSourceName, tables: job.tables, types: job.newTypes, relations: job.newRelations,
                  taxonomies: job.newTaxonomies ?? 0, links: job.newSpecializations ?? 0, events: job.newTimeEvents
                })
              : job.message || job.state}
        </span>
      )}
    </section>
  );
};

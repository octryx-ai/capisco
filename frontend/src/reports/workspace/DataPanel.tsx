import React from 'react';
import { useTranslation } from 'react-i18next';
import { PageQueriesSection } from '../../appbuilder/components/panels/PageQueriesSection';
import type { ReportParameter, ResolvedParameters } from '../model/types';

interface Props {
  datasets: any[];
  resolved: ResolvedParameters | null;
  parameters: ReportParameter[];
  onTestParams: () => void;
}

/** "Data": the page queries (the App Builder's own editor) and the values the report parameters give them. */
export const DataPanel: React.FC<Props> = ({ datasets, resolved, parameters, onTestParams }) => {
  const { t } = useTranslation();
  const values = resolved?.values || {};
  return (
    <div className="rb-field" style={{ gap: 8 }}>
      <span className="rb-lbl">{t('reports.data.values', { defaultValue: 'Parameter values for the queries' })}</span>
      {parameters.length === 0 ? (
        <span className="rb-hint">{t('reports.params.none', { defaultValue: 'This report has no parameters.' })}</span>
      ) : (
        <dl className="rb-kv">
          {Object.keys(values).length === 0 ? (
            <>
              <dt>-</dt>
              <dd className="rb-hint">{t('reports.data.noValues', { defaultValue: 'Not resolved yet.' })}</dd>
            </>
          ) : (
            Object.entries(values).map(([key, value]) => (
              <React.Fragment key={key}>
                <dt>
                  <code>
                    {'${'}
                    {key}
                    {'}'}
                  </code>
                </dt>
                <dd>{value === null || value === undefined || value === '' ? '∅' : String(value)}</dd>
              </React.Fragment>
            ))
          )}
        </dl>
      )}
      <button type="button" className="rb-btn" onClick={onTestParams}>
        {t('reports.toolbar.params', { defaultValue: 'Test parameters' })}
      </button>
      <span className="rb-lbl">{t('reports.data.queries', { defaultValue: 'Page queries' })}</span>
      <PageQueriesSection datasets={datasets} embedded />
    </div>
  );
};

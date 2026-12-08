import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';

const SHAPES = ['', 'logs', 'spans', 'metrics'];
const UNITS = ['ns', 'us', 'ms', 's'];

/**
 * The telemetry shape of a saved dataset: logs, spans or metrics, which column plays each role, the duration unit and
 * attributes that are masked. Saved on its own (PUT /api/datasets/{id}/telemetry); the suggestion reads OTel columns.
 */
export default function DatasetTelemetrySection({ translate, datasetId, getBackendUrl, getApiHeaders }) {
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState({ shape: '', columns: {}, durationUnit: 'ns', maskedAttributes: [] });
  const [saving, setSaving] = useState(false);
  const url = `${getBackendUrl()}/api/datasets/${datasetId}/telemetry`;

  useEffect(() => {
    if (!datasetId) return;
    axios.get(url, { headers: getApiHeaders(), withCredentials: true })
      .then(({ data }) => {
        setInfo(data);
        if (data.settings) setDraft({ durationUnit: 'ns', maskedAttributes: [], ...data.settings });
      })
      .catch(() => setInfo({ error: true }));
  }, [datasetId]);

  if (!datasetId) {
    return (
      <CxDialogSection title={translate('componentProps.dataset.telemetry.title', 'Telemetry')}>
        <span className="cx-dlg-field__help">{translate('componentProps.dataset.telemetry.saveFirst', 'Save the dataset first; then it can be read as logs, traces or metrics.')}</span>
      </CxDialogSection>
    );
  }
  if (!info) return null;
  const shapeLabel = s => ({
    '': translate('componentProps.dataset.telemetry.shape.none', 'Not telemetry'),
    logs: translate('componentProps.dataset.telemetry.shape.logs', 'Log lines'),
    spans: translate('componentProps.dataset.telemetry.shape.spans', 'Spans (traces)'),
    metrics: translate('componentProps.dataset.telemetry.shape.metrics', 'Metric points')
  })[s];
  const roles = (info.roles || []).filter(r => r.shape === draft.shape);
  const columns = info.columns || [];
  const setColumn = (role, value) => setDraft(d => ({ ...d, columns: { ...d.columns, [role]: value || undefined } }));

  const save = async () => {
    setSaving(true);
    try {
      const body = draft.shape ? { ...draft, columns: Object.fromEntries(Object.entries(draft.columns).filter(([, v]) => v)) } : {};
      const { data } = await axios.put(url, body, { headers: getApiHeaders(), withCredentials: true });
      setInfo(i => ({ ...i, settings: data.settings }));
      toast.success(translate('componentProps.dataset.telemetry.saved', 'Telemetry settings saved'));
    } catch (e) {
      toast.error(e?.response?.data?.error || translate('componentProps.dataset.telemetry.failed', 'The telemetry settings could not be saved'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <CxDialogSection
      title={translate('componentProps.dataset.telemetry.title', 'Telemetry')}
      help={translate('componentProps.dataset.telemetry.help', 'Read this dataset as log lines, spans or metric points in the log view, trace view and time series widgets.')}
      actions={info.suggestion && (
        <button type="button" className="cx-btn" onClick={() => setDraft({ durationUnit: 'ns', maskedAttributes: [], ...info.suggestion })}>
          {translate('componentProps.dataset.telemetry.useSuggestion', 'Use OpenTelemetry columns')}
        </button>
      )}
    >
      <CxFieldGrid cols={2}>
        <CxField label={translate('componentProps.dataset.telemetry.shape', 'Shape')} htmlFor="telemetry-shape">
          <select id="telemetry-shape" className="cx-dlg-input" value={draft.shape || ''}
            onChange={e => setDraft(d => ({ ...d, shape: e.target.value }))}>
            {SHAPES.map(s => <option key={s} value={s}>{shapeLabel(s)}</option>)}
          </select>
        </CxField>
        {draft.shape === 'spans' && (
          <CxField label={translate('componentProps.dataset.telemetry.durationUnit', 'Unit of the duration column')} htmlFor="telemetry-unit">
            <select id="telemetry-unit" className="cx-dlg-input" value={draft.durationUnit || 'ns'}
              onChange={e => setDraft(d => ({ ...d, durationUnit: e.target.value }))}>
              {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </CxField>
        )}
      </CxFieldGrid>
      {draft.shape && (
        <CxFieldGrid cols={3}>
          {roles.map(r => (
            <CxField key={r.role} label={`${r.role}${r.required ? ' *' : ''}`} htmlFor={`telemetry-${r.role}`}>
              <select id={`telemetry-${r.role}`} className="cx-dlg-input" value={draft.columns?.[r.role] || ''}
                onChange={e => setColumn(r.role, e.target.value)}>
                <option value="">{translate('componentProps.dataset.telemetry.noColumn', '(none)')}</option>
                {columns.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </CxField>
          ))}
        </CxFieldGrid>
      )}
      {draft.shape && (
        <CxField label={translate('componentProps.dataset.telemetry.masked', 'Masked attributes (comma-separated)')} htmlFor="telemetry-masked">
          <input id="telemetry-masked" className="cx-dlg-input" placeholder="card.number, user.email"
            value={(draft.maskedAttributes || []).join(', ')}
            onChange={e => setDraft(d => ({ ...d, maskedAttributes: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))} />
        </CxField>
      )}
      <Notice tone="info" title={translate('componentProps.dataset.telemetry.tenantTitle', 'Tenants')}>
        {translate('componentProps.dataset.telemetry.tenantText', "Every read adds the data source's tenant condition, like any other query of this dataset. Masked attributes show *** and cannot be filtered.")}
      </Notice>
      <div>
        <button type="button" className="cx-btn cx-btn--primary" onClick={save} disabled={saving}>
          {saving ? translate('componentProps.dataset.telemetry.saving', 'Saving…') : translate('componentProps.dataset.telemetry.save', 'Save telemetry settings')}
        </button>
      </div>
    </CxDialogSection>
  );
}

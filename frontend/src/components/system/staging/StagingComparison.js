import React from 'react';
import { Download } from 'lucide-react';
import { CxEmpty, Notice, SettingsSection } from '../../ui/SettingsSection';
import { HINTS, kindLabel, verdictLabel, verdictTone } from './stagingLabels';

const SqlChanges = ({ t, changes }) => (
  <details style={{ borderBottom: '1px solid var(--apb-border)' }}>
    <summary className="cursor-pointer select-none" style={{ padding: '8px 16px', fontSize: '12px', color: 'var(--apb-heading)' }}>
      {t('staging.sqlChanges', { defaultValue: 'Changed SQL' })}
      <span className="cx-badge cx-badge--sm" style={{ marginLeft: '8px' }}>
        {changes.length}
      </span>
    </summary>
    <div className="max-h-96 overflow-auto space-y-3" style={{ padding: '0 16px 12px' }}>
      {changes.map((c, i) => (
        <div key={i}>
          <div className="cx-mono break-all cx-muted" style={{ fontSize: '11px' }}>
            {c.file} · {c.location}
          </div>
          <pre
            className="cx-mono overflow-x-auto"
            style={{
              fontSize: '11px',
              margin: '4px 0 0',
              padding: '8px',
              background: 'var(--apb-surface-sunken)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)'
            }}
          >
            {(c.diff || '').split('\n').map((line, j) => (
              <div key={j} style={{ color: line.startsWith('+ ') ? 'var(--cs-ok-ink)' : line.startsWith('- ') ? 'var(--cs-danger-ink)' : 'var(--apb-muted)' }}>
                {line}
              </div>
            ))}
          </pre>
        </div>
      ))}
    </div>
  </details>
);

const ChangeTable = ({ t, items }) => (
  <table className="cx-table">
    <colgroup>
      <col style={{ width: '150px' }} />
      <col />
      <col style={{ width: '300px' }} />
    </colgroup>
    <thead>
      <tr>
        <th scope="col">{t('staging.kind', { defaultValue: 'Kind' })}</th>
        <th scope="col">{t('staging.name', { defaultValue: 'Name' })}</th>
        <th scope="col">{t('staging.verdict', { defaultValue: 'Change' })}</th>
      </tr>
    </thead>
    <tbody>
      {items.map((x, i) => (
        <tr key={i}>
          <td className="cx-muted" style={{ verticalAlign: 'top' }}>
            {kindLabel(t, x.kind)}
          </td>
          <td style={{ verticalAlign: 'top' }}>
            <span style={{ color: 'var(--apb-heading)' }}>{x.name}</span>
            {/* The changed fields tell WHAT changes before anybody presses Import. */}
            {(x.fields || []).length > 0 && (
              <ul className="mt-1 space-y-1">
                {x.fields.map((f, j) => (
                  <li key={j} className="cx-mono cx-muted" style={{ fontSize: '11px' }}>
                    {f}
                  </li>
                ))}
              </ul>
            )}
          </td>
          <td style={{ verticalAlign: 'top' }}>
            <span className={verdictTone(x.verdict)}>{verdictLabel(t, x.verdict)}</span>
            {x.note && (
              <div className="cx-muted" style={{ fontSize: '11px', marginTop: '2px' }}>
                {t(`staging.note.${x.note}`, {
                  defaultValue: HINTS[x.note] || x.note,
                  value: x.noteValue || ''
                })}
              </div>
            )}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** The preview of an import: shown first, so nothing is imported without seeing what changes. */
const StagingComparison = ({ t, comparison, visible, onlyChanges, setOnlyChanges, loading, onCancel, onImport }) => (
  <SettingsSection
    title={t('staging.whatWouldChange', { defaultValue: 'What an import would change' })}
    help={`${comparison.target.name} · ${comparison.files} ${t('staging.files', { defaultValue: 'files' })}`}
    body="flush"
    actions={
      <>
        <button type="button" onClick={onCancel} className="cx-btn">
          {t('common.cancel', { defaultValue: 'Cancel' })}
        </button>
        <button type="button" onClick={onImport} disabled={loading} className="cx-btn cx-btn--primary">
          <Download size={13} />
          {t('staging.import', { defaultValue: 'Import' })}
        </button>
      </>
    }
  >
    <div className="flex flex-wrap items-center" style={{ gap: '6px', padding: '8px 16px', borderBottom: '1px solid var(--apb-border)' }}>
      {Object.entries(comparison.summary || {}).map(([verdictInfo, n]) => (
        <span key={verdictInfo} className={verdictTone(verdictInfo)}>
          {verdictLabel(t, verdictInfo)} <span className="tabular-nums">{n}</span>
        </span>
      ))}
      <label className="ml-auto flex items-center gap-2 cx-switch-label">
        <input type="checkbox" checked={onlyChanges} onChange={e => setOnlyChanges(e.target.checked)} />
        {t('staging.onlyChanges', { defaultValue: 'Only what changes' })}
      </label>
    </div>
    {comparison.conflictCount > 0 && (
      <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--apb-border)' }}>
        <Notice
          tone="warn"
          title={t('staging.conflictsPreview', {
            defaultValue: '{{count}} object(s) were changed here since the last pull/import and would be overwritten',
            count: comparison.conflictCount
          })}
        >
          <span className="cx-mono break-all" style={{ fontSize: '11px' }}>
            {(comparison.conflicts || []).slice(0, 20).join(', ')}
          </span>
        </Notice>
      </div>
    )}
    {(comparison.sqlChanges || []).length > 0 && <SqlChanges t={t} changes={comparison.sqlChanges} />}
    <div className="max-h-96 overflow-auto">
      {visible.length === 0 && (
        <CxEmpty
          title={t('staging.nothingToDo', {
            defaultValue: 'Nothing would change - this environment already matches the repository.'
          })}
        />
      )}
      {visible.length > 0 && <ChangeTable t={t} items={visible} />}
    </div>
  </SettingsSection>
);

export default StagingComparison;

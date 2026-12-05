import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader, Status } from '../../ui';
import { CxEmpty, SettingsSection } from '../../ui/SettingsSection';
import {
  MASK_TYPES,
  decide,
  deletePolicy,
  listColumns,
  listDataSources,
  listDecisions,
  listPolicies,
  listTables,
  reviewColumns,
  savePolicy,
  undecide,
  type FieldDecision,
  type Policy,
  type ReviewRow
} from '../../../privacy/privacyApi';
import type { TFunc } from '../../../utils/translateFunction';

/** Administrators decide which source columns to mask and who sees masked values. The catalogue proposes candidates and decisions are audited. */
const PersonalDataPage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="cx-form-page">
      <PageHeader
        title={t('privacy.admin.title', { defaultValue: 'Personal data' })}
        description={t('privacy.admin.description', {
          defaultValue:
            'Decide per source column whether it is masked while a user works with masking on, and who must ' +
            'work masked. Masking happens on the server; filters still compare the real values.'
        })}
      />
      <PolicySection />
      <FieldSection />
    </div>
  );
};

const typeLabel = (t: TFunc, m: string) => t(`privacy.maskType.${m}`, { defaultValue: m });

const PolicySection: React.FC = () => {
  const { t } = useTranslation();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [draft, setDraft] = useState<Policy>({ scope: 'ROLE', scopeValue: '', mode: 'MANDATORY', note: '' });
  const load = useCallback(() => {
    listPolicies()
      .then(setPolicies)
      .catch(() => setPolicies([]));
  }, []);
  useEffect(load, [load]);

  const save = () =>
    savePolicy(draft)
      .then(() => {
        toast.success(t('privacy.admin.policySaved', { defaultValue: 'Policy saved.' }));
        setDraft({ ...draft, scopeValue: '', note: '' });
        load();
      })
      .catch(e => toast.error(e?.response?.data?.error || t('privacy.admin.saveFailed', { defaultValue: 'Could not be saved.' })));

  return (
    <SettingsSection
      data-testid="privacy-policies"
      title={t('privacy.admin.policies', { defaultValue: 'Masking policies' })}
      help={t('privacy.admin.policiesHint', {
        defaultValue:
          'Without a policy the switch is optional and off. Mandatory: users in scope cannot switch masking off. ' +
          'On by default: masking starts on, switching it off is logged. A tenant policy covers the tenants below it.'
      })}
      body="flush"
      footer={
        <div className="cx-savebar" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label className="cx-field">
            <span className="cx-field__label">{t('privacy.admin.scope', { defaultValue: 'Scope' })}</span>
            <select className="cx-select" value={draft.scope} onChange={e => setDraft({ ...draft, scope: e.target.value as Policy['scope'] })}>
              <option value="ALL">{t('privacy.admin.scopeAll', { defaultValue: 'Everybody' })}</option>
              <option value="ROLE">{t('privacy.admin.scopeRole', { defaultValue: 'Role' })}</option>
              <option value="GROUP">{t('privacy.admin.scopeGroup', { defaultValue: 'Group (id)' })}</option>
              <option value="TENANT">{t('privacy.admin.scopeTenant', { defaultValue: 'Tenant (id)' })}</option>
            </select>
          </label>
          {draft.scope !== 'ALL' && (
            <label className="cx-field">
              <span className="cx-field__label">{t('privacy.admin.scopeValue', { defaultValue: 'Role name or id' })}</span>
              <input className="cx-input" value={draft.scopeValue} onChange={e => setDraft({ ...draft, scopeValue: e.target.value })} />
            </label>
          )}
          <label className="cx-field">
            <span className="cx-field__label">{t('privacy.admin.mode', { defaultValue: 'Mode' })}</span>
            <select className="cx-select" value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Policy['mode'] })}>
              <option value="MANDATORY">{t('privacy.admin.mandatory', { defaultValue: 'Mandatory' })}</option>
              <option value="DEFAULT_ON">{t('privacy.admin.defaultOn', { defaultValue: 'On by default' })}</option>
            </select>
          </label>
          <label className="cx-field" style={{ flex: 1, minWidth: '160px' }}>
            <span className="cx-field__label">{t('privacy.admin.note', { defaultValue: 'Note' })}</span>
            <input className="cx-input" value={draft.note || ''} onChange={e => setDraft({ ...draft, note: e.target.value })} />
          </label>
          <button type="button" className="cx-btn cx-btn--primary" onClick={save} disabled={draft.scope !== 'ALL' && !draft.scopeValue.trim()}>
            <Plus size={13} aria-hidden="true" />
            {t('privacy.admin.savePolicy', { defaultValue: 'Save policy' })}
          </button>
        </div>
      }
    >
      {policies.length === 0 ? (
        <CxEmpty title={t('privacy.noPoliciesTitle', { defaultValue: 'No policy' })}>
          {t('privacy.admin.noPolicies', { defaultValue: 'No policy - masking is optional and off for everybody.' })}
        </CxEmpty>
      ) : (
        <table className="cx-table">
          <caption className="sr-only">{t('privacy.admin.policies', { defaultValue: 'Masking policies' })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('privacy.admin.scope', { defaultValue: 'Scope' })}</th>
              <th scope="col" style={{ width: '150px' }}>
                {t('privacy.admin.mode', { defaultValue: 'Mode' })}
              </th>
              <th scope="col">{t('privacy.admin.note', { defaultValue: 'Note' })}</th>
              <th scope="col" style={{ width: '220px' }}>
                {t('privacy.admin.changed', { defaultValue: 'Changed' })}
              </th>
              <th scope="col" style={{ width: '56px' }}>
                <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {policies.map(p => (
              <tr key={p.id}>
                <td>
                  {p.scope === 'ALL' ? (
                    t('privacy.admin.scopeAll', { defaultValue: 'Everybody' })
                  ) : (
                    <>
                      <span className="cx-muted">{p.scope}</span> <span className="cx-mono">{p.scopeValue}</span>
                    </>
                  )}
                </td>
                <td>
                  <Status tone={p.mode === 'MANDATORY' ? 'warning' : 'ok'}>
                    {p.mode === 'MANDATORY'
                      ? t('privacy.admin.mandatory', { defaultValue: 'Mandatory' })
                      : t('privacy.admin.defaultOn', { defaultValue: 'On by default' })}
                  </Status>
                </td>
                <td>{p.note || ''}</td>
                <td className="cx-muted tabular-nums">{[p.changedBy, p.changedAt?.replace('T', ' ').slice(0, 16)].filter(Boolean).join(' · ')}</td>
                <td style={{ textAlign: 'right' }}>
                  <button
                    type="button"
                    className="cx-btn cx-btn--icon cx-btn--danger"
                    onClick={() => p.id && deletePolicy(p.id).then(load)}
                    aria-label={t('common.delete', { defaultValue: 'Delete' })}
                    title={t('common.delete', { defaultValue: 'Delete' })}
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SettingsSection>
  );
};

const FieldSection: React.FC = () => {
  const { t } = useTranslation();
  const [sources, setSources] = useState<Array<{ id: number; name: string }>>([]);
  const [source, setSource] = useState<number | null>(null);
  const [tables, setTables] = useState<string[]>([]);
  const [table, setTable] = useState('');
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [decisions, setDecisions] = useState<FieldDecision[]>([]);

  // a link from the chart builder's dataset setup names the source and table (?dataSource=7&table=sales.orders): preselected
  const [wanted] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const id = Number(q.get('dataSource'));
    return { source: Number.isFinite(id) && id > 0 ? id : null, table: q.get('table') || '' };
  });
  useEffect(() => {
    listDataSources()
      .then(list => {
        setSources(list);
        if (wanted.source && list.some(s => s.id === wanted.source)) setSource(wanted.source);
      })
      .catch(() => setSources([]));
  }, [wanted]);
  const loadDecisions = useCallback((id: number) => {
    listDecisions(id)
      .then(setDecisions)
      .catch(() => setDecisions([]));
  }, []);
  useEffect(() => {
    setTable('');
    setRows([]);
    setTables([]);
    if (source) {
      listTables(source)
        .then(list => {
          setTables(list);
          if (source === wanted.source && wanted.table) {
            const name = wanted.table.toLowerCase();
            const hit =
              list.find(x => x.toLowerCase() === name) || list.find(x => name.endsWith(`.${x.toLowerCase()}`) || x.toLowerCase().endsWith(`.${name}`));
            if (hit) setTable(hit);
          }
        })
        .catch(() => setTables([]));
      loadDecisions(source);
    }
  }, [source, loadDecisions, wanted]);
  const review = useCallback(
    async (tbl: string) => {
      if (!source || !tbl) {
        setRows([]);
        return;
      }
      const columns = await listColumns(source, tbl).catch(() => [] as string[]);
      setRows(await reviewColumns(source, tbl, columns).catch(() => []));
    },
    [source]
  );
  useEffect(() => {
    void review(table);
  }, [table, review]);

  const set = (column: string, value: string, note?: string) => {
    if (!source) return;
    decide({ dataSourceId: source, table, column, masked: value !== 'NONE', maskType: value === 'NONE' ? null : value, note })
      .then(() => {
        void review(table);
        loadDecisions(source);
      })
      .catch(e => toast.error(e?.response?.data?.error || t('privacy.admin.saveFailed', { defaultValue: 'Could not be saved.' })));
  };
  const remove = (id: number) =>
    undecide(id).then(() => {
      void review(table);
      if (source) loadDecisions(source);
    });

  return (
    <SettingsSection
      data-testid="privacy-fields"
      title={t('privacy.admin.fields', { defaultValue: 'Source columns' })}
      help={t('privacy.fieldsHelp', { defaultValue: 'Pick a data source and a table, then decide per column. The catalogue only proposes.' })}
      body="flush"
      actions={
        <>
          <select
            className="cx-select"
            aria-label={t('privacy.admin.dataSource', { defaultValue: 'Data source' })}
            title={t('privacy.admin.dataSource', { defaultValue: 'Data source' })}
            value={source ?? ''}
            onChange={e => setSource(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">{t('privacy.admin.dataSource', { defaultValue: 'Data source' })}: —</option>
            {sources.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            className="cx-select"
            aria-label={t('privacy.admin.table', { defaultValue: 'Table' })}
            title={t('privacy.admin.table', { defaultValue: 'Table' })}
            value={table}
            onChange={e => setTable(e.target.value)}
            disabled={!source}
          >
            <option value="">{t('privacy.admin.table', { defaultValue: 'Table' })}: —</option>
            {tables.map(x => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </>
      }
    >
      {!table && (
        <CxEmpty title={t('privacy.pickTitle', { defaultValue: 'No table chosen' })}>
          {t('privacy.pickHint', { defaultValue: 'Choose a data source and a table above to review its columns.' })}
        </CxEmpty>
      )}
      {table && (
        <table className="cx-table">
          <caption className="sr-only">{table}</caption>
          <thead>
            <tr>
              <th scope="col" style={{ width: '26%' }}>
                {t('privacy.admin.column', { defaultValue: 'Column' })}
              </th>
              <th scope="col" style={{ width: '34%' }}>
                {t('privacy.admin.decision', { defaultValue: 'Decision' })}
              </th>
              <th scope="col">{t('privacy.admin.proposal', { defaultValue: 'Proposal' })}</th>
              <th scope="col" style={{ width: '56px' }}>
                <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const d = r.decision;
              const value = d ? (d.masked ? d.maskType || 'FULL' : 'NONE') : '';
              return (
                <tr key={r.column}>
                  <td>
                    <span className="cx-mono" style={{ color: 'var(--apb-heading)' }}>
                      {r.column}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center" style={{ gap: '8px' }}>
                      <select
                        className="cx-select"
                        style={{ maxWidth: '240px' }}
                        aria-label={`${r.column}`}
                        value={value}
                        onChange={e => e.target.value && set(r.column, e.target.value, d?.note)}
                      >
                        <option value="">{t('privacy.admin.undecided', { defaultValue: 'not decided (not masked)' })}</option>
                        <option value="NONE">{t('privacy.page.notPersonal', { defaultValue: 'not personal' })}</option>
                        {MASK_TYPES.map(m => (
                          <option key={m} value={m}>
                            {typeLabel(t, m)}
                          </option>
                        ))}
                      </select>
                      {d?.decidedBy && (
                        <span className="cx-muted" style={{ fontSize: '11px' }}>
                          {d.decidedBy}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    {r.suggestion && (
                      <button
                        type="button"
                        className="cx-btn"
                        onClick={() => set(r.column, r.suggestion!.type)}
                        title={t('privacy.admin.takeProposal', { defaultValue: 'Mask as proposed' })}
                      >
                        {t('privacy.admin.looksLike', { defaultValue: 'Looks like: {{label}}', label: r.suggestion.label })} → {typeLabel(t, r.suggestion.type)}
                      </button>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {d && (
                      <button
                        type="button"
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        onClick={() => remove(d.id)}
                        title={t('privacy.admin.undecide', { defaultValue: 'Remove decision' })}
                        aria-label={t('privacy.admin.undecide', { defaultValue: 'Remove decision' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {source && (
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--apb-border)' }}>
          <h3 className="cx-subhead">{t('privacy.admin.allDecisions', { defaultValue: 'All decisions on this data source' })}</h3>
          {decisions.length === 0 ? (
            <p className="cx-muted" style={{ fontSize: '12px' }}>
              {t('privacy.admin.noDecisions', { defaultValue: 'None yet - nothing of this source is masked.' })}
            </p>
          ) : (
            <ul className="cx-chips">
              {decisions.map(d => (
                <li key={d.id} className="cx-chip">
                  <span>
                    {d.tableName}.{d.columnName}
                  </span>
                  <span className="cx-muted">
                    {d.masked ? typeLabel(t, d.maskType || 'FULL') : t('privacy.page.notPersonal', { defaultValue: 'not personal' })}
                    {d.decidedBy ? ` · ${d.decidedBy}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </SettingsSection>
  );
};

export default PersonalDataPage;

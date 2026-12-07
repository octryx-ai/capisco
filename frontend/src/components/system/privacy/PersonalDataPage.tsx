import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '../../ui/Layout';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { CxBadge, CxCard, CxEmpty, CxIconButton, CxTableCard } from '../../ui/CxTable';
import { useConfirm } from '../../../context/ConfirmContext';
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
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [draft, setDraft] = useState<Policy>({ scope: 'ROLE', scopeValue: '', mode: 'MANDATORY', note: '' });
  const load = useCallback(() => {
    listPolicies()
      .then(setPolicies)
      .catch(() => setPolicies([]));
  }, []);
  useEffect(load, [load]);

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || (draft.scope !== 'ALL' && !draft.scopeValue.trim())) return;
    setSaving(true);
    void savePolicy(draft)
      .then(() => {
        toast.success(t('privacy.admin.policySaved', { defaultValue: 'Policy saved.' }));
        setDraft({ ...draft, scopeValue: '', note: '' });
        setEditing(false);
        load();
      })
      .catch(e => toast.error(e?.response?.data?.error || t('privacy.admin.saveFailed', { defaultValue: 'Could not be saved.' })))
      .finally(() => setSaving(false));
  };
  const remove = async (policy: Policy) => {
    if (policy.id && await confirm({
      message: t('privacy.admin.deletePolicyConfirm', { defaultValue: 'Delete this masking policy?' })
    })) {
      await deletePolicy(policy.id);
      load();
    }
  };

  const title = t('privacy.admin.policies', { defaultValue: 'Masking policies' });
  return (
    <section data-testid="privacy-policies" className="space-y-2">
      <PageHeader title={title} count={policies.length} description={t('privacy.admin.policiesHint', {
        defaultValue:
          'Without a policy the switch is optional and off. Mandatory: users in scope cannot switch masking off. ' +
          'On by default: masking starts on, switching it off is logged. A tenant policy covers the tenants below it.'
      })}>
        <button type="button" className="cx-btn cx-btn--primary" onClick={() => setEditing(true)}>
          <Plus size={13} aria-hidden="true" />
          {t('privacy.admin.addPolicy', { defaultValue: 'Add policy' })}
        </button>
      </PageHeader>
      <CxTableCard
        caption={title}
        columns={[
          { label: t('privacy.admin.scope', { defaultValue: 'Scope' }) },
          { label: t('privacy.admin.mode', { defaultValue: 'Mode' }), width: '150px' },
          { label: t('privacy.admin.note', { defaultValue: 'Note' }) },
          { label: t('privacy.admin.changed', { defaultValue: 'Changed' }), width: '220px' },
          { label: t('common.actions', { defaultValue: 'Actions' }), width: '56px', hidden: true }
        ]}
        hasRows={policies.length > 0}
        empty={t('privacy.noPoliciesTitle', { defaultValue: 'No policy' })}
      >
        {policies.map(p => (
          <tr key={p.id}>
            <td>
              <span className="cx-table__name">
                {p.scope === 'ALL' ? t('privacy.admin.scopeAll', { defaultValue: 'Everybody' }) : p.scopeValue}
              </span>
              {p.scope !== 'ALL' && (
                <span className="cx-table__desc">
                  {p.scope === 'ROLE'
                    ? t('privacy.admin.scopeRole', { defaultValue: 'Role' })
                    : p.scope === 'GROUP'
                      ? t('privacy.admin.scopeGroup', { defaultValue: 'Group (id)' })
                      : t('privacy.admin.scopeTenant', { defaultValue: 'Tenant (id)' })}
                </span>
              )}
            </td>
            <td>
              <CxBadge tone={p.mode === 'MANDATORY' ? 'warn' : 'ok'}>
                {p.mode === 'MANDATORY'
                  ? t('privacy.admin.mandatory', { defaultValue: 'Mandatory' })
                  : t('privacy.admin.defaultOn', { defaultValue: 'On by default' })}
              </CxBadge>
            </td>
            <td>{p.note || ''}</td>
            <td className="cx-muted tabular-nums">{[p.changedBy, p.changedAt?.replace('T', ' ').slice(0, 16)].filter(Boolean).join(' · ')}</td>
            <td style={{ textAlign: 'right' }}>
              <CxIconButton
                label={t('common.delete', { defaultValue: 'Delete' })}
                icon={<Trash2 size={13} />}
                onClick={() => void remove(p)}
              />
            </td>
          </tr>
        ))}
      </CxTableCard>
      {editing && (
        <CxDialog
          title={t('privacy.admin.addPolicy', { defaultValue: 'Add policy' })}
          onClose={() => setEditing(false)}
          closeDisabled={saving}
          onSubmit={save}
          footer={
            <>
              <button type="button" className="cx-btn" disabled={saving} onClick={() => setEditing(false)}>
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="submit" className="cx-btn cx-btn--primary" disabled={saving || (draft.scope !== 'ALL' && !draft.scopeValue.trim())}>
                {t('privacy.admin.savePolicy', { defaultValue: 'Save policy' })}
              </button>
            </>
          }
        >
          <CxDialogSection>
            <CxFieldGrid>
              <CxField htmlFor="privacy-policy-scope" label={t('privacy.admin.scope', { defaultValue: 'Scope' })}>
                <select id="privacy-policy-scope" className="cx-dlg-input" value={draft.scope} onChange={e => setDraft({ ...draft, scope: e.target.value as Policy['scope'] })}>
                  <option value="ALL">{t('privacy.admin.scopeAll', { defaultValue: 'Everybody' })}</option>
                  <option value="ROLE">{t('privacy.admin.scopeRole', { defaultValue: 'Role' })}</option>
                  <option value="GROUP">{t('privacy.admin.scopeGroup', { defaultValue: 'Group (id)' })}</option>
                  <option value="TENANT">{t('privacy.admin.scopeTenant', { defaultValue: 'Tenant (id)' })}</option>
                </select>
              </CxField>
              {draft.scope !== 'ALL' && (
                <CxField htmlFor="privacy-policy-scope-value" label={t('privacy.admin.scopeValue', { defaultValue: 'Role name or id' })}>
                  <input id="privacy-policy-scope-value" className="cx-dlg-input" value={draft.scopeValue} onChange={e => setDraft({ ...draft, scopeValue: e.target.value })} />
                </CxField>
              )}
              <CxField htmlFor="privacy-policy-mode" label={t('privacy.admin.mode', { defaultValue: 'Mode' })}>
                <select id="privacy-policy-mode" className="cx-dlg-input" value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Policy['mode'] })}>
                  <option value="MANDATORY">{t('privacy.admin.mandatory', { defaultValue: 'Mandatory' })}</option>
                  <option value="DEFAULT_ON">{t('privacy.admin.defaultOn', { defaultValue: 'On by default' })}</option>
                </select>
              </CxField>
              <CxField htmlFor="privacy-policy-note" label={t('privacy.admin.note', { defaultValue: 'Note' })}>
                <input id="privacy-policy-note" className="cx-dlg-input" value={draft.note || ''} onChange={e => setDraft({ ...draft, note: e.target.value })} />
              </CxField>
            </CxFieldGrid>
          </CxDialogSection>
        </CxDialog>
      )}
    </section>
  );
};

const FieldSection: React.FC = () => {
  const { t } = useTranslation();
  const confirm = useConfirm();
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
  const remove = async (id: number) => {
    if (!await confirm({
      message: t('privacy.admin.removeDecisionConfirm', { defaultValue: 'Remove this masking decision?' })
    })) return;
    await undecide(id);
    void review(table);
    if (source) loadDecisions(source);
  };

  return (
    <section data-testid="privacy-fields" className="space-y-2">
      <PageHeader
        title={t('privacy.admin.fields', { defaultValue: 'Source columns' })}
        description={t('privacy.fieldsHelp', { defaultValue: 'Pick a data source and a table, then decide per column. The catalogue only proposes.' })}
        count={table ? rows.length : undefined}
        filters={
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
      />
      {!table && <CxEmpty>{t('privacy.pickTitle', { defaultValue: 'No table chosen' })}</CxEmpty>}
      {table && (
        <CxTableCard
          caption={table}
          columns={[
            { label: t('privacy.admin.column', { defaultValue: 'Column' }), width: '26%' },
            { label: t('privacy.admin.decision', { defaultValue: 'Decision' }), width: '34%' },
            { label: t('privacy.admin.proposal', { defaultValue: 'Proposal' }) },
            { label: t('common.actions', { defaultValue: 'Actions' }), width: '56px', hidden: true }
          ]}
          hasRows={rows.length > 0}
          empty={t('privacy.admin.noColumns', { defaultValue: 'No columns' })}
        >
          {rows.map(r => {
            const d = r.decision;
            const value = d ? (d.masked ? d.maskType || 'FULL' : 'NONE') : '';
            return (
              <tr key={r.column}>
                <td>
                  <span className="cx-table__name">{r.column}</span>
                </td>
                <td>
                  <div className="flex items-center" style={{ gap: '8px' }}>
                    <select
                      className="cx-dlg-input"
                      style={{ maxWidth: '240px' }}
                      aria-label={r.column}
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
                    <CxIconButton
                      label={t('privacy.admin.undecide', { defaultValue: 'Remove decision' })}
                      icon={<Trash2 size={13} />}
                      onClick={() => void remove(d.id)}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </CxTableCard>
      )}
      {source && (
        <CxCard title={t('privacy.admin.allDecisions', { defaultValue: 'All decisions on this data source' })}>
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
        </CxCard>
      )}
    </section>
  );
};

export default PersonalDataPage;

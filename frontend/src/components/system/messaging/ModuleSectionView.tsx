import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '../../../context/ConfirmContext';
import { SectionValuesForm } from './SectionValuesForm';
import type { ActionOutcome, ModuleSection, SectionAction, SectionRow } from './moduleSectionModel';
import { cellText, safeRedirect } from './moduleSectionModel';
import { useSectionRecords } from './useModuleSections';
import { useMessagingApi } from './useMessagingApi';
import { HeaderActions, IconAction, OutcomeDialog, TableCard, needsDialog, toastOutcome } from './messagingUi';

type Editing = { kind: 'record'; row: SectionRow | null } | { kind: 'action'; action: SectionAction; row: SectionRow | null };

/** One module screen rendered from its description: the list, its form and its buttons. */
export function ModuleSectionView({ section }: { section: ModuleSection }) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { rows, error, save, remove, run } = useSectionRecords(section.id);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [outcome, setOutcome] = useState<{ title: string; result: ActionOutcome } | null>(null);
  const [notice, setNotice] = useState('');
  const editable = section.fields.length > 0;
  const rowActions = section.actions.filter(a => a.row);
  const sectionActions = section.actions.filter(a => !a.row);
  const hasActions = editable || rowActions.length > 0;
  const api = useMessagingApi();
  const [workspaces, setWorkspaces] = useState<{ id: number; name: string }[]>([]);
  const needsWorkspaces = [...section.fields, ...section.actions.flatMap(a => a.inputs)].some(f => f.type === 'WORKSPACE');

  useEffect(() => {
    if (!needsWorkspaces) return;
    api('/workspaces').then((list: any[]) => setWorkspaces((list || []).map(w => ({ id: w.id, name: w.name })))).catch(() => setWorkspaces([]));
  }, [api, needsWorkspaces]);

  const start = async (action: SectionAction, row: SectionRow | null) => {
    if (action.inputs.length > 0) {
      setEditing({ kind: 'action', action, row });
      return;
    }
    if (action.confirm && !(await confirm({ title: action.label, message: action.confirm, danger: true }))) return;
    await execute(action, row, {});
  };

  const execute = async (action: SectionAction, row: SectionRow | null, input: Record<string, string>) => {
    try {
      const result = await run(action.id, row ? row.id : null, input);
      const target = safeRedirect(result.redirectUrl);
      if (target) {
        window.location.assign(target);
        return;
      }
      setNotice('');
      setEditing(null);
      if (needsDialog(result)) setOutcome({ title: action.label, result });
      else toastOutcome(result, t('messaging.actionDone', { defaultValue: 'Done.' }), t('messaging.actionFailed', { defaultValue: 'The action failed.' }));
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const removeRow = async (row: SectionRow) => {
    const ok = await confirm({
      title: t('messaging.deleteRecordTitle', { defaultValue: 'Delete this entry?' }),
      message: t('messaging.deleteRecordMessage', { defaultValue: 'It is removed from {{section}}.', section: section.label }),
      danger: true
    });
    if (!ok) return;
    try {
      await remove(row.id);
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const columns = [
    ...section.columns.map(c => ({ label: c.label })),
    ...(hasActions ? [{ label: t('common.actions', { defaultValue: 'Actions' }), hidden: true, align: 'right' as const }] : [])
  ];

  return (
    <div className="msg-stack" data-section={section.id}>
      <div className="msg-section-head">
        <h2 className="msg-section-head__title">{section.label}</h2>
        {section.description && (
          <span className="msg-section-head__info" title={section.description}>
            <Info size={13} aria-hidden="true" />
            <span className="sr-only">{section.description}</span>
          </span>
        )}
        <span className="cx-badge">{rows.length}</span>
      </div>
      <HeaderActions>
        {sectionActions.map(action => (
          <button key={action.id} type="button" className="cx-btn" onClick={() => start(action, null)}>{action.label}</button>
        ))}
        {editable && (
          <button type="button" className="cx-btn cx-btn--primary" onClick={() => setEditing({ kind: 'record', row: null })}>
            <Plus size={13} aria-hidden="true" /> {t('messaging.newRecord', { defaultValue: 'New' })}
          </button>
        )}
      </HeaderActions>
      {(error || notice) && <div className="msg-alert" role="alert">{notice || error}</div>}
      <TableCard caption={section.label} columns={columns} hasRows={rows.length > 0}
                 empty={t('messaging.noRecords', { defaultValue: 'Nothing here yet' })}>
        {rows.map(row => (
          <tr key={row.id}>
            {section.columns.map((c, i) => (
              <td key={c.key} className={i === 0 ? 'msg-cell-name' : undefined}>{cellText(row.cells[c.key])}</td>
            ))}
            {hasActions && (
              <td>
                <div className="cx-table__actions msg-row-actions">
                  {rowActions.filter(a => row.actions.includes(a.id)).map(action => (
                    <button key={action.id} type="button" className="cx-btn msg-btn-sm" onClick={() => start(action, row)}>{action.label}</button>
                  ))}
                  {editable && (
                    <>
                      <IconAction label={t('common.edit', { defaultValue: 'Edit' })} icon={<Pencil size={13} />}
                                  onClick={() => setEditing({ kind: 'record', row })} />
                      <IconAction label={t('common.delete', { defaultValue: 'Delete' })} icon={<Trash2 size={13} />} danger
                                  onClick={() => removeRow(row)} />
                    </>
                  )}
                </div>
              </td>
            )}
          </tr>
        ))}
      </TableCard>
      {editing?.kind === 'record' && (
        <SectionValuesForm key={editing.row?.id || 'new'} title={editing.row ? section.label : `${section.label}: ${t('messaging.newRecord', { defaultValue: 'New' })}`}
                           fields={section.fields} stored={editing.row?.values} idPrefix={`sec-${section.id}`} workspaces={workspaces}
                           submitLabel={t('common.save', { defaultValue: 'Save' })}
                           onSubmit={async values => { await save(editing.row ? editing.row.id : null, values); setEditing(null); }}
                           onCancel={() => setEditing(null)} />
      )}
      {editing?.kind === 'action' && (
        <SectionValuesForm key={editing.action.id} title={editing.action.label} fields={editing.action.inputs}
                           idPrefix={`act-${section.id}-${editing.action.id}`} submitLabel={editing.action.label} workspaces={workspaces}
                           onSubmit={values => execute(editing.action, editing.row, values)}
                           onCancel={() => setEditing(null)} />
      )}
      {outcome && <OutcomeDialog title={outcome.title} outcome={outcome.result} onClose={() => setOutcome(null)} />}
    </div>
  );
}

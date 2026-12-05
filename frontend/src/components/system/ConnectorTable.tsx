import { Trash2 } from 'lucide-react';
import type { Catalogue, Definition } from './connectorModel';
import type { TFunc } from '../../utils/translateFunction';

type ConnectorTableProps = {
  t: TFunc;
  busy: boolean;
  catalogue: Catalogue | null;
  definitions: Definition[];
  deployment: Catalogue['targets'];
  targetOf: (ref: string) => Catalogue['targets'][number] | undefined;
  label: (item: { label: string }) => string;
  edit: (definition: Definition) => void;
  remove: (definition: Definition) => void;
};

/** The registered connectors and the deployment's own targets, with their state and the edit and remove actions. */
export function ConnectorTable({ t, busy, catalogue, definitions, deployment, targetOf, label, edit, remove }: ConnectorTableProps) {
  return (
    <>
      <div className="cx-table-card">
        <table className="cx-table">
          <caption className="sr-only">{t('serviceIntegrations.registered', { defaultValue: 'Registered connectors' })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('serviceConnections.name', { defaultValue: 'Name' })}</th>
              <th scope="col">{t('serviceIntegrations.serviceConnection', { defaultValue: 'Service connection' })}</th>
              <th scope="col">{t('serviceIntegrations.operations', { defaultValue: 'Operations' })}</th>
              <th scope="col">{t('serviceIntegrations.state', { defaultValue: 'State' })}</th>
              <th scope="col">{t('common.actions', { defaultValue: 'Actions' })}</th>
            </tr>
          </thead>
          <tbody>
            {definitions.map(d => {
              const view = targetOf(d.targetRef);
              return (
                <tr key={d.targetRef}>
                  <td>
                    <span className="cx-table__name">{label(d)}</span>
                    <div className="cx-table__desc">{`${d.targetRef} · v${d.revision}`}</div>
                  </td>
                  <td>{d.serviceConnection}</td>
                  <td>{d.operations.length}</td>
                  <td>
                    {view?.problem ? (
                      <span role="alert">{t('serviceIntegrations.notUsable', { defaultValue: 'Not usable: {{problem}}', problem: view.problem })}</span>
                    ) : (
                      <span className={d.active ? 'cx-badge cx-badge--ok' : 'cx-badge'}>
                        {d.active
                          ? t('serviceConnections.active', { defaultValue: 'Active' })
                          : t('serviceIntegrations.switchedOff', { defaultValue: 'Switched off' })}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="apb-control-actions">
                      <button disabled={busy} onClick={() => edit(d)}>
                        {t('common.edit', { defaultValue: 'Edit' })}
                      </button>
                      <button disabled={busy} aria-label={t('props.common.remove', { defaultValue: 'Remove' })} onClick={() => remove(d)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {deployment.map(target => (
              <tr key={`deployment-${target.targetRef}`}>
                <td>
                  <span className="cx-table__name">{target.label}</span>
                  <div className="cx-table__desc">{`${target.targetRef} · ${t('serviceIntegrations.fromDeployment', { defaultValue: 'from the deployment' })}`}</div>
                </td>
                <td>—</td>
                <td>{(catalogue?.operations || []).filter(o => o.targetRef === target.targetRef).length}</td>
                <td>
                  {target.problem ? (
                    <span role="alert">{target.problem}</span>
                  ) : (
                    t('serviceIntegrations.activeReadOnly', { defaultValue: 'Active (read only)' })
                  )}
                </td>
                <td>{null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import useWorkspaces from '../../../hooks/useWorkspaces';
import { serviceTargetsApi } from '../../../components/ServiceTargets/serviceTargetsApi';
import { ObjectTargetsPanel } from '../../../components/ServiceTargets/ObjectTargetsPanel';
import '../../../components/Objects/objects.css';
import type { ComponentRenderProps } from '../registry';
import { substituteVars } from '../../utils/textResolve';

/** The service target clocks of one object on a page; type and id usually come from page parameters. */
export const ServiceTargetsComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const backend = getBackendUrl();
  const api = useMemo(() => serviceTargetsApi(backend, getApiHeaders()), [backend]);
  const p = component.properties || {};
  const type = String(p.objectType || '').trim();
  // ${param.x} names a page parameter; a {{...}} binding arrives resolved.
  const id = substituteVars(String(p.objectId || ''), null).trim();
  const workspace = String(p.workspace || '').trim() || active?.key || null;
  if (!type || !id) {
    return editMode ? (
      <p className="obj-muted" style={{ padding: '0.5rem' }}>
        {t('objects.fields.configure', { defaultValue: 'Name the object type and the object id, e.g. ${param.id}.' })}
      </p>
    ) : null;
  }
  return <ObjectTargetsPanel api={api} workspace={workspace} type={type} id={id} title={component.content || undefined} />;
};

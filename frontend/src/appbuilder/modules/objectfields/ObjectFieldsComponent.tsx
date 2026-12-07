import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import useWorkspaces from '../../../hooks/useWorkspaces';
import { objectApi } from '../../../components/Objects/objectApi';
import { ObjectFieldsPanel } from '../../../components/Objects/ObjectFieldsPanel';
import '../../../components/Objects/objects.css';
import type { ComponentRenderProps } from '../registry';
import { substituteVars } from '../../utils/textResolve';

/**
 * The record fields of one object on a page: the type and id usually come from page parameters, e.g. ${param.id}.
 * Saving runs the type's save workflow, like every button.
 */
export const ObjectFieldsComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { active } = useWorkspaces();
  const backend = getBackendUrl();
  const api = useMemo(() => objectApi(backend, getApiHeaders()), [backend]);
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
  return <ObjectFieldsPanel api={api} workspace={workspace} type={type} id={id} title={component.content || undefined} />;
};

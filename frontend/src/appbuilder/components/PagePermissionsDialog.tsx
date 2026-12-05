import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Shield, X, Plus, Trash2, Loader2, Users, UserCheck } from 'lucide-react';
import { getBackendUrl, getAuthHeaders } from '../utils/backend';
import {
  overlayStyle,
  dialogStyle,
  headerStyle,
  footerStyle,
  labelStyle,
  inputStyle,
  hintStyle,
  thStyle,
  tdStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  iconButtonStyle,
  errorStyle,
  infoStyle
} from './pagePermissionsDialogStyles';
import type { TFunc } from '../../utils/translateFunction';

/**
 * Maintains a page's permissions (VIEW, EDIT, PUBLISH, DELETE) on roles OR groups; either match grants access.
 * A level without any entry is open to every logged-in user, and ADMIN and the owner may always do everything.
 */

export const PERMISSION_LEVELS = ['VIEW', 'EDIT', 'PUBLISH', 'DELETE'] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

/**
 * The level names the user reads. A function of `t` rather than a constant:
 * the labels have to follow a language switch, and a module-level object
 * would freeze whatever language was loaded first.
 */
const levelLabels = (t: TFunc): Record<PermissionLevel, string> => ({
  VIEW: t('pagePermissions.level.view', { defaultValue: 'View' }),
  EDIT: t('pagePermissions.level.edit', { defaultValue: 'Edit' }),
  PUBLISH: t('pagePermissions.level.publish', { defaultValue: 'Publish' }),
  DELETE: t('pagePermissions.level.delete', { defaultValue: 'Delete' })
});

interface PermissionEntry {
  subjectType: 'ROLE' | 'GROUP';
  roleName?: string | null;
  groupId?: number | null;
  permission: PermissionLevel;
}

interface SubjectRow {
  key: string;
  subjectType: 'ROLE' | 'GROUP';
  roleName?: string;
  groupId?: number;
  label: string;
  levels: Set<PermissionLevel>;
}

interface Props {
  pageId: number | string;
  pageName?: string;
  onClose: () => void;
  onSaved?: () => void;
}

export const PagePermissionsDialog: React.FC<Props> = ({ pageId, pageName, onClose, onSaved }) => {
  const { t } = useTranslation();
  const LEVEL_LABEL = useMemo(() => levelLabels(t), [t]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [owner, setOwner] = useState<string>('');
  const [rows, setRows] = useState<SubjectRow[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [availableGroups, setAvailableGroups] = useState<Array<{ id: number; name: string }>>([]);
  const [newSubjectType, setNewSubjectType] = useState<'ROLE' | 'GROUP'>('ROLE');
  const [newRole, setNewRole] = useState('');
  const [newGroup, setNewGroup] = useState<string>('');

  const groupName = useCallback(
    (id?: number) => {
      const g = availableGroups.find(x => x.id === id);
      return g ? g.name : t('pagePermissions.unnamedGroup', { defaultValue: 'Group {{id}}', id });
    },
    [availableGroups, t]
  );

  const buildRows = useCallback(
    (entries: PermissionEntry[], groups: Array<{ id: number; name: string }>): SubjectRow[] => {
      const map = new Map<string, SubjectRow>();
      entries.forEach(e => {
        const key = e.subjectType === 'ROLE' ? `ROLE:${e.roleName}` : `GROUP:${e.groupId}`;
        if (!map.has(key)) {
          const g = groups.find(x => x.id === e.groupId);
          map.set(key, {
            key,
            subjectType: e.subjectType,
            roleName: e.roleName || undefined,
            groupId: e.groupId ?? undefined,
            label:
              e.subjectType === 'ROLE' ? String(e.roleName) : g ? g.name : t('pagePermissions.unnamedGroup', { defaultValue: 'Group {{id}}', id: e.groupId }),
            levels: new Set<PermissionLevel>()
          });
        }
        map.get(key)!.levels.add(e.permission);
      });
      return Array.from(map.values());
    },
    [t]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = getAuthHeaders(true);
      const [permResp, subjResp] = await Promise.all([
        fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/permissions`, { headers, credentials: 'include' }),
        fetch(`${getBackendUrl()}/api/appbuilder/v2/permission-subjects`, { headers, credentials: 'include' })
      ]);
      if (!permResp.ok) {
        throw new Error(
          t('pagePermissions.loadFailed', {
            defaultValue: 'Permissions could not be loaded (HTTP {{status}})',
            status: permResp.status
          })
        );
      }

      const subjects = subjResp.ok ? await subjResp.json() : { roles: [], groups: [] };
      const groups: Array<{ id: number; name: string }> = Array.isArray(subjects.groups) ? subjects.groups : [];
      setAvailableRoles(Array.isArray(subjects.roles) ? subjects.roles : []);
      setAvailableGroups(groups);

      const data = await permResp.json();
      setOwner(data.owner || '');
      setCanManage(!!data.canManage);
      setRows(buildRows(Array.isArray(data.entries) ? data.entries : [], groups));
    } catch (e: any) {
      setError(e?.message || t('pagePermissions.unknownError', { defaultValue: 'Unknown error' }));
    } finally {
      setLoading(false);
    }
  }, [pageId, buildRows, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (rowKey: string, level: PermissionLevel) => {
    setRows(prev =>
      prev.map(r => {
        if (r.key !== rowKey) return r;
        const levels = new Set(r.levels);
        if (levels.has(level)) levels.delete(level);
        else levels.add(level);
        return { ...r, levels };
      })
    );
  };

  const addRow = () => {
    if (newSubjectType === 'ROLE') {
      const role = newRole
        .trim()
        .toUpperCase()
        .replace(/^ROLE_/, '');
      if (!role) return;
      const key = `ROLE:${role}`;
      if (rows.some(r => r.key === key)) return;
      setRows(prev => [...prev, { key, subjectType: 'ROLE', roleName: role, label: role, levels: new Set<PermissionLevel>(['VIEW']) }]);
      setNewRole('');
    } else {
      const gid = parseInt(newGroup, 10);
      if (!Number.isFinite(gid)) return;
      const key = `GROUP:${gid}`;
      if (rows.some(r => r.key === key)) return;
      setRows(prev => [...prev, { key, subjectType: 'GROUP', groupId: gid, label: groupName(gid), levels: new Set<PermissionLevel>(['VIEW']) }]);
      setNewGroup('');
    }
  };

  const removeRow = (rowKey: string) => setRows(prev => prev.filter(r => r.key !== rowKey));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const entries: PermissionEntry[] = [];
      rows.forEach(r => {
        r.levels.forEach(level => {
          entries.push(
            r.subjectType === 'ROLE'
              ? { subjectType: 'ROLE', roleName: r.roleName, permission: level }
              : { subjectType: 'GROUP', groupId: r.groupId, permission: level }
          );
        });
      });

      const resp = await fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${pageId}/permissions`, {
        method: 'PUT',
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ owner: owner.trim() || null, entries })
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(
          t('pagePermissions.saveFailed', {
            defaultValue: 'Saving failed (HTTP {{status}}): {{detail}}',
            status: resp.status,
            detail: text
          })
        );
      }
      onSaved?.();
      onClose();
    } catch (e: any) {
      setError(e?.message || t('pagePermissions.unknownError', { defaultValue: 'Unknown error' }));
    } finally {
      setSaving(false);
    }
  };

  /** Which levels are currently unrestricted (not a single entry)? */
  const openLevels = useMemo(() => {
    return PERMISSION_LEVELS.filter(level => !rows.some(r => r.levels.has(level)));
  }, [rows]);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={e => e.stopPropagation()}>
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={18} style={{ color: 'var(--apb-primary, #2f5ba8)' }} />
            <span style={{ fontWeight: 600 }}>
              {t('pagePermissions.title', { defaultValue: 'Permissions' })}
              {pageName ? `: ${pageName}` : ''}
            </span>
          </div>
          <button onClick={onClose} style={iconButtonStyle} title={t('pagePermissions.close', { defaultValue: 'Close' })}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--apb-muted, #656c7a)' }}>
              <Loader2 size={16} className="animate-spin" /> {t('pagePermissions.loading', { defaultValue: 'Loading...' })}
            </div>
          ) : (
            <>
              {error && <div style={errorStyle}>{error}</div>}

              {!canManage && (
                <div style={infoStyle}>
                  {t('pagePermissions.readOnly', {
                    defaultValue: 'Only ADMIN or the owner of this page may change its permissions. This view is read-only.'
                  })}
                </div>
              )}

              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>{t('pagePermissions.owner', { defaultValue: 'Owner (username)' })}</label>
                <input
                  value={owner}
                  onChange={e => setOwner(e.target.value)}
                  disabled={!canManage}
                  placeholder={t('pagePermissions.ownerPlaceholder', { defaultValue: 'Leave empty for no owner' })}
                  style={inputStyle}
                />
                <div style={hintStyle}>
                  {t('pagePermissions.ownerHint', {
                    defaultValue: 'The owner may always view, edit, publish and delete the page.'
                  })}
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr>
                    <th style={thStyle}>{t('pagePermissions.subject', { defaultValue: 'Role / group' })}</th>
                    {PERMISSION_LEVELS.map(l => (
                      <th key={l} style={{ ...thStyle, textAlign: 'center', width: 96 }}>
                        {LEVEL_LABEL[l]}
                      </th>
                    ))}
                    <th style={{ ...thStyle, width: 40 }} />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={PERMISSION_LEVELS.length + 2} style={{ ...tdStyle, color: 'var(--apb-muted, #656c7a)' }}>
                        {t('pagePermissions.noEntries', {
                          defaultValue: 'No entries - the page is open to every signed-in user.'
                        })}
                      </td>
                    </tr>
                  )}
                  {rows.map(r => (
                    <tr key={r.key}>
                      <td style={tdStyle}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {r.subjectType === 'ROLE' ? <UserCheck size={14} style={{ color: '#70478c' }} /> : <Users size={14} style={{ color: '#2f5ba8' }} />}
                          {r.label}
                          <span style={{ color: 'var(--apb-muted, #656c7a)', fontSize: '11px' }}>
                            {r.subjectType === 'ROLE'
                              ? t('pagePermissions.role', { defaultValue: 'Role' })
                              : t('pagePermissions.group', { defaultValue: 'Group' })}
                          </span>
                        </span>
                      </td>
                      {PERMISSION_LEVELS.map(l => (
                        <td key={l} style={{ ...tdStyle, textAlign: 'center', padding: 0 }}>
                          {/* The label is the click target: the whole cell toggles, not just the 13px box */}
                          <label
                            title={t('pagePermissions.levelFor', {
                              defaultValue: '{{level}} for {{subject}}',
                              level: LEVEL_LABEL[l],
                              subject: r.label
                            })}
                            style={{
                              display: 'block',
                              padding: '10px 0',
                              cursor: canManage ? 'pointer' : 'default'
                            }}
                          >
                            <input type="checkbox" checked={r.levels.has(l)} disabled={!canManage} onChange={() => toggle(r.key, l)} />
                          </label>
                        </td>
                      ))}
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        {canManage && (
                          <button
                            onClick={() => removeRow(r.key)}
                            style={iconButtonStyle}
                            title={t('pagePermissions.removeRow', { defaultValue: 'Remove row' })}
                          >
                            <Trash2 size={14} style={{ color: '#c02f2f' }} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {canManage && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <select value={newSubjectType} onChange={e => setNewSubjectType(e.target.value as 'ROLE' | 'GROUP')} style={{ ...inputStyle, width: 120 }}>
                    <option value="ROLE">{t('pagePermissions.role', { defaultValue: 'Role' })}</option>
                    <option value="GROUP">{t('pagePermissions.group', { defaultValue: 'Group' })}</option>
                  </select>

                  {newSubjectType === 'ROLE' ? (
                    <>
                      <input
                        list="appbuilder-role-options"
                        value={newRole}
                        onChange={e => setNewRole(e.target.value)}
                        placeholder={t('pagePermissions.rolePlaceholder', { defaultValue: 'Role name' })}
                        style={{ ...inputStyle, width: 260 }}
                      />
                      <datalist id="appbuilder-role-options">
                        {availableRoles.map(r => (
                          <option key={r} value={r} />
                        ))}
                      </datalist>
                    </>
                  ) : (
                    <select value={newGroup} onChange={e => setNewGroup(e.target.value)} style={{ ...inputStyle, width: 260 }}>
                      <option value="">{t('pagePermissions.chooseGroup', { defaultValue: '-- Choose group --' })}</option>
                      {availableGroups.map(g => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <button onClick={addRow} style={secondaryButtonStyle}>
                    <Plus size={14} style={{ marginRight: 4 }} /> {t('pagePermissions.add', { defaultValue: 'Add' })}
                  </button>
                </div>
              )}

              {openLevels.length > 0 && (
                <div style={{ ...infoStyle, marginTop: 16 }}>
                  {t('pagePermissions.openLevels', { defaultValue: 'Open to every signed-in user:' })}{' '}
                  <strong>{openLevels.map(l => LEVEL_LABEL[l]).join(', ')}</strong>.{' '}
                  {t('pagePermissions.openLevelsHint', {
                    defaultValue: 'Tick at least one box in a column to restrict that level.'
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div style={footerStyle}>
          <button onClick={onClose} style={secondaryButtonStyle}>
            {t('pagePermissions.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button onClick={save} disabled={!canManage || saving || loading} style={primaryButtonStyle}>
            {saving ? t('pagePermissions.saving', { defaultValue: 'Saving...' }) : t('pagePermissions.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PagePermissionsDialog;

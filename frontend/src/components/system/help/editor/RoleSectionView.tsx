import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { getAuthHeaders, getBackendUrl } from '../../../../appbuilder/utils/backend';
import { normalizeRoles, splitRoles } from './roleSection';

let cached: Promise<string[]> | null = null;

/** The picker lists nontechnical roles and always includes ADMIN. A failed load is retried when the picker next opens. */
export function loadRoleNames(): Promise<string[]> {
  if (cached) return cached;
  cached = fetch(`${getBackendUrl()}/api/roles`, { headers: getAuthHeaders(), credentials: 'include' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((list: any[]) => {
      const names = (Array.isArray(list) ? list : []).filter(r => r && !r.technical).map(r => String(r.roleName || ''));
      return splitRoles(['ADMIN', ...names].join(',')).sort((a, b) => a.localeCompare(b));
    })
    .catch(() => {
      cached = null;
      return ['ADMIN'];
    });
  return cached;
}

/**
 * The section as an author sees it: a quiet frame, a bar with the roles as
 * pills, and the content below it. Readers get no frame - for them the section
 * is either there or not.
 */
export default function RoleSectionView({ node, updateAttributes, editor, getPos }: ReactNodeViewProps) {
  const { t } = useTranslation();
  const roles = splitRoles(node.attrs.roles);
  const [options, setOptions] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    loadRoleNames().then(r => on && setOptions(r));
    return () => {
      on = false;
    };
  }, []);
  const all = [...options, ...roles.filter(r => !options.includes(r))];

  const toggle = (role: string) => {
    const next = roles.includes(role) ? roles.filter(r => r !== role) : [...roles, role];
    if (next.length) updateAttributes({ roles: normalizeRoles(next) });
  };
  const remove = () => {
    const pos = getPos();
    if (typeof pos === 'number') editor.chain().focus().unsetRoleSection(pos).run();
  };
  const label = t('helpAdmin.rolesSection', { defaultValue: 'Visible to roles' });

  return (
    <NodeViewWrapper className="apb-rolesection" data-roles={normalizeRoles(node.attrs.roles)}>
      <div className="apb-rolesection__bar" contentEditable={false}>
        <ShieldCheck size={13} aria-hidden="true" />
        <span className="apb-rolesection__label">{label}</span>
        {roles.map(r => (
          <span key={r} className="apb-rolesection__pill">
            {r}
          </span>
        ))}
        {editor.isEditable && (
          <Popover className="apb-rolesection__edit">
            <PopoverButton className="apb-rolesection__button" aria-label={t('helpAdmin.rolesChange', { defaultValue: 'Change roles' })}>
              {t('helpAdmin.rolesChange', { defaultValue: 'Change roles' })}
              <ChevronDown size={12} aria-hidden="true" />
            </PopoverButton>
            <PopoverPanel anchor="bottom end" className="apb-rolesection__menu">
              <fieldset>
                <legend className="apb-rolesection__legend">{label}</legend>
                {all.map(role => {
                  const checked = roles.includes(role);
                  const last = checked && roles.length === 1;
                  return (
                    <label
                      key={role}
                      className="apb-rolesection__option"
                      title={last ? t('helpAdmin.rolesAtLeastOne', { defaultValue: 'At least one role - or remove the restriction' }) : undefined}
                    >
                      <input type="checkbox" checked={checked} disabled={last} onChange={() => toggle(role)} />
                      <span>{role}</span>
                    </label>
                  );
                })}
              </fieldset>
              <p className="apb-rolesection__hint">
                {t('helpAdmin.rolesHint', { defaultValue: 'Readers without one of these roles do not get this section. Administrators see everything.' })}
              </p>
              <button type="button" className="apb-rolesection__remove" onClick={remove}>
                {t('helpAdmin.rolesRemove', { defaultValue: 'Remove restriction' })}
              </button>
            </PopoverPanel>
          </Popover>
        )}
      </div>
      <NodeViewContent className="apb-rolesection__body" />
    </NodeViewWrapper>
  );
}

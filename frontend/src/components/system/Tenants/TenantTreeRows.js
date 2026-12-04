import React from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Edit, Tag, Trash2 } from 'lucide-react';
import TenantIdCell from './TenantIdCell';

const TenantRow = ({ tenant, depth, below, isOpen, ctx }) => {
  const { translate, tree, duplicateIds, blindIds, onToggle, onAddAlias, onEdit, onDelete } = ctx;
  return (
    <tr>
      <td>
        <div className="flex items-center gap-1 min-w-0" style={{ paddingLeft: `${depth * 20}px` }}>
          {below > 0 ? (
            <button
              type="button"
              onClick={() => onToggle(tenant.id)}
              className="admin-directory-tree-toggle"
              aria-expanded={isOpen}
              title={isOpen
                ? translate('componentTenant.tenant.collapse', 'Collapse')
                : translate('componentTenant.tenant.expand', 'Expand')}
            >
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="admin-directory-tree-spacer" aria-hidden="true" />
          )}
          <span className="cx-table__name" style={depth === 0 ? undefined : { fontWeight: 500 }}>{tenant.name}</span>
          {tree.orphans.has(tenant.id) && (
            <span className="cx-badge cx-badge--sm cx-badge--warn" style={{ marginLeft: 6 }}
              title={translate('componentTenant.tenant.orphanHint',
                'Its parent tenant no longer exists, so it is shown at the top level')}>
              <AlertTriangle size={10} aria-hidden="true" />
              {translate('componentTenant.tenant.orphan', 'parent missing')}
            </span>
          )}
          {below > 0 && !isOpen && (
            <span className="admin-directory-tree-count" style={{ marginLeft: 6 }}>
              {translate('componentTenant.tenant.childCount', '{count} below')
                .replace('{count}', below)}
            </span>
          )}
        </div>
      </td>
      <td>
        <TenantIdCell
          value={tenant.externalKey}
          isDuplicate={duplicateIds.has(String(tenant.externalKey))}
          isBlind={blindIds.has(tenant.id)}
          translate={translate}
        />
      </td>
      <td className="admin-directory-num admin-directory-muted" style={{ textAlign: 'right' }}>
        {Object.keys(tenant.propertyValues || {}).length}
      </td>
      <td className="admin-directory-actions-cell">
        <div className="cx-table__actions">
          <button type="button" onClick={() => onAddAlias(tenant)}
            className="cx-btn cx-btn--icon"
            title={translate('componentTenant.tenant.alias.add', 'Add alias')}>
            <Tag size={13} />
          </button>
          <button type="button" onClick={() => onEdit(tenant)}
            className="cx-btn cx-btn--icon"
            title={translate('componentTenant.tenant.action.edit', 'Edit')}>
            <Edit size={13} />
          </button>
          <button type="button" onClick={() => onDelete(tenant)}
            className="cx-btn cx-btn--icon cx-btn--danger"
            title={translate('componentTenant.tenant.action.delete', 'Delete')}>
            <Trash2 size={13} />
          </button>
        </div>
      </td>
    </tr>
  );
};

const AliasRow = ({ tenant, alias, depth, ctx }) => {
  const { translate, onEditAlias, onDeleteAlias } = ctx;
  return (
    <tr>
      <td>
        <div className="flex items-center gap-1 min-w-0" style={{ paddingLeft: `${(depth + 1) * 20}px` }}>
          <span className="admin-directory-tree-spacer" aria-hidden="true" />
          <Tag size={12} className="shrink-0" aria-hidden="true"
            style={{ color: 'var(--apb-muted)', marginRight: 4 }} />
          <span className="admin-directory-mono admin-directory-truncate">{alias.aliasKey}</span>
          <span className="cx-badge cx-badge--sm" style={{ marginLeft: 6 }}>
            {translate('componentTenant.tenant.alias.badge', 'Alias')}
          </span>
        </div>
      </td>
      <td className="admin-directory-muted">
        <span className="admin-directory-truncate">
          {translate('componentTenant.tenant.alias.usesTenantIds',
            'Uses the identifiers of {tenant}')
            .replace('{tenant}', tenant.name)}
        </span>
      </td>
      <td className="admin-directory-num admin-directory-muted" style={{ textAlign: 'right' }}>
        {Object.keys(alias.propertyValues || {}).length}
      </td>
      <td className="admin-directory-actions-cell">
        <div className="cx-table__actions">
          <button type="button" onClick={() => onEditAlias(tenant, alias)}
            className="cx-btn cx-btn--icon"
            title={translate('componentTenant.tenant.action.edit', 'Edit')}>
            <Edit size={13} />
          </button>
          <button type="button" onClick={() => onDeleteAlias(alias)}
            className="cx-btn cx-btn--icon cx-btn--danger"
            title={translate('componentTenant.tenant.action.delete', 'Delete')}>
            <Trash2 size={13} />
          </button>
        </div>
      </td>
    </tr>
  );
};

/**
 * The rows of one subtree, parent first and children indented below; aliases count as things below a tenant.
 * Collapsed nodes say how many entries they hide, and a cycle in the hierarchy data is cut off.
 */
export const tenantTreeRows = (tenant, depth, seen, ctx) => {
  if (seen.has(tenant.id)) return [];
  const own = new Set(seen).add(tenant.id);
  const { tree, matching, expanded, aliasesOf } = ctx;
  const children = (tree.childrenOf.get(tenant.id) || [])
    .filter(child => !matching || matching.has(child.id));
  const ownAliases = aliasesOf.get(tenant.id) || [];
  const below = children.length + ownAliases.length;
  const isOpen = matching ? true : expanded.has(tenant.id);
  const rows = [
    <TenantRow key={tenant.id} tenant={tenant} depth={depth} below={below} isOpen={isOpen} ctx={ctx} />,
  ];
  if (isOpen) {
    // Aliases first, then sub-tenants: an alias shares this tenant's identifiers, a sub-tenant is a tenant of its own.
    ownAliases.forEach(alias => rows.push(
      <AliasRow key={`alias-${alias.id}`} tenant={tenant} alias={alias} depth={depth} ctx={ctx} />));
    children.forEach(child => rows.push(...tenantTreeRows(child, depth + 1, own, ctx)));
  }
  return rows;
};

import React from 'react';
import { Plus, X, Search } from 'lucide-react';

export default function MenuRoleFields({ formData, t, parentRoles, iconSearchTerm, setIconSearchTerm, availableRoles, addRoleToForm, setFormData }) {
  return (
    <div className="col-span-2">
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {formData.type === 'section'
          ? t('app.menu.accessRoles', { defaultValue: 'Access roles (who may see this section)' })
          : parentRoles.length > 0
            ? t('app.menu.additionalRoles', { defaultValue: 'Additional roles (on top of the inherited ones)' })
            : t('app.menu.requiredRoles', { defaultValue: 'Required roles' })
        }
      </label>

      {/* Role search and tag selector */}
      <div className="mb-2">
        <div className="relative">
          <input
            type="text"
            placeholder={t('app.menu.searchRole', { defaultValue: 'Search a role...' })}
            className="input w-full"
            value={iconSearchTerm}
            onChange={(e) => setIconSearchTerm(e.target.value)}
          />
          <div className="absolute right-2 top-2">
            <Search size={18} className="text-gray-400" />
          </div>
        </div>

        {/* Search results */}
        {iconSearchTerm && (
          <div className="border border-gray-300 rounded mt-1 max-h-40 overflow-y-auto">
            {availableRoles
              .filter(role =>
                role.roleName.toLowerCase().includes(iconSearchTerm.toLowerCase()) ||
                (role.description && role.description.toLowerCase().includes(iconSearchTerm.toLowerCase()))
              )
              .filter(role => !formData.roles.includes(role.roleName))
              .map(role => (
                <div
                  key={role.roleName}
                  onClick={() => addRoleToForm(role.roleName)}
                  className="p-2 hover:bg-blue-50 cursor-pointer flex items-center"
                >
                  <Plus size={14} className="mr-2 text-blue-500" />
                  <span className="font-medium">{role.roleName}</span>
                  {role.description && <span className="text-gray-500 dark:text-gray-400 text-sm ml-1">({role.description})</span>}
                </div>
              ))}
            {iconSearchTerm.length > 0 &&
             !availableRoles.some(role => role.roleName.toLowerCase().includes(iconSearchTerm.toLowerCase())) && (
              <div className="p-2 text-gray-500 dark:text-gray-400 text-center">
                {t('app.menu.roleNotFound', {
                  defaultValue: 'No role "{{name}}" found. Only registered roles can be used.',
                  name: iconSearchTerm
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Selected roles as tags */}
      <div className="flex flex-wrap gap-2 min-h-10 p-2 bg-gray-50 border border-gray-300 rounded">
        {formData.roles.length === 0 && (
          <div className="text-gray-500 dark:text-gray-400 text-sm">{t('app.menu.noRoles', { defaultValue: "No roles selected" })}</div>
        )}
        {formData.roles.map(roleName => {
          const role = availableRoles.find(r => r.roleName === roleName) || { roleName };
          return (
            <div
              key={roleName}
              className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full flex items-center"
            >
              <span>{role.roleName}</span>
              <button
                type="button"
                onClick={() => setFormData({
                  ...formData,
                  roles: formData.roles.filter(r => r !== roleName)
                })}
                className="btn-icon ml-1"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {parentRoles.length > 0 && (
        <div className="mt-1 text-xs text-amber-700">
          {t('app.menu.inheritedRolesHint', {
            defaultValue: 'Note: this entry already inherits the roles {{roles}}',
            roles: parentRoles.join(', ')
          })}
        </div>
      )}
    </div>
  );
}

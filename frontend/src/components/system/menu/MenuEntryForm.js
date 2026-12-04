import MenuRoleFields from './MenuRoleFields';
import React from 'react';
import { Save, Info } from 'lucide-react';
import IconSelector from './MenuIconSelector';

export default function MenuEntryForm({
  editingItem,
  formData,
  t,
  handleSubmit,
  setFormData,
  getAvailableParents,
  parentRoles,
  availableEntrypoints,
  iconSearchTerm,
  setIconSearchTerm,
  availableRoles,
  addRoleToForm,
  resetForm
}) {
  return (
    <div className="bg-white p-4 rounded mb-6">
      <h2 className="text-lg font-medium mb-4">
        {editingItem
          ? formData.type === 'section'
            ? t('app.menu.editSection', { defaultValue: 'Edit the section' })
            : t('app.menu.editItem', { defaultValue: 'Edit the menu item' })
          : formData.type === 'section'
            ? t('app.menu.newSection', { defaultValue: 'New section' })
            : t('app.menu.newItem', { defaultValue: 'New menu item' })}
      </h2>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.menu.type', { defaultValue: 'Type' })}</label>
            <div className="flex items-center space-x-4 mb-4">
              <div className="flex items-center">
                <input
                  type="radio"
                  id="type-section"
                  name="type"
                  checked={formData.type === 'section'}
                  onChange={() =>
                    setFormData({
                      ...formData,
                      type: 'section',
                      icon: '' // Sections don't have icons
                    })
                  }
                  className="h-4 w-4 text-blue-600"
                />
                <label htmlFor="type-section" className="ml-2 text-sm text-gray-700">
                  {t('app.menu.section', { defaultValue: 'Section' })}
                </label>
              </div>

              <div className="flex items-center">
                <input
                  type="radio"
                  id="type-menu"
                  name="type"
                  checked={formData.type === 'item'}
                  onChange={() =>
                    setFormData({
                      ...formData,
                      type: 'item'
                    })
                  }
                  className="h-4 w-4 text-blue-600"
                />
                <label htmlFor="type-menu" className="ml-2 text-sm text-gray-700">
                  {t('app.menu.item', { defaultValue: 'Menu item' })}
                </label>
              </div>
            </div>
          </div>

          <div className={formData.type === 'item' ? '' : 'col-span-2'}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.menu.titleRequired', { defaultValue: 'Title *' })}</label>
            <input type="text" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} className="input w-full" required />
          </div>

          {/* Update i18n Key field with improved label and description */}
          <div className={formData.type === 'item' ? '' : 'col-span-2'}>
            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
              i18n Key
              <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(optional)</span>
            </label>
            <input
              type="text"
              value={formData.translationKey || ''}
              onChange={e => setFormData({ ...formData, translationKey: e.target.value })}
              className="input w-full"
              placeholder=""
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('app.menu.i18nKeyHint', {
                defaultValue: 'The i18n key is used to translate the menu title. The title itself is only shown when no translation is found for that key.'
              })}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('app.menu.stages', { defaultValue: 'Stages' })}
              <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(optional)</span>
            </label>
            <input
              type="text"
              value={formData.stages || ''}
              onChange={e => setFormData({ ...formData, stages: e.target.value })}
              className="input w-full"
              placeholder="non-prod"
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('app.menu.stagesHint', {
                defaultValue: 'Only on these installations (comma-separated, e.g. non-prod); elsewhere the entry does not exist. Empty = everywhere.'
              })}
            </p>
          </div>

          {/* Parent selector - now available for both sections and items */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {formData.type === 'section'
                ? t('app.menu.parentSection', { defaultValue: 'Parent section' })
                : t('app.menu.parent', { defaultValue: 'Parent item' })}
            </label>
            <select
              value={formData.parentId || ''}
              onChange={e =>
                setFormData({
                  ...formData,
                  parentId: e.target.value ? parseInt(e.target.value) : null
                })
              }
              className="input w-full"
            >
              <option value="">{t('app.pleaseChoose', { defaultValue: 'Please choose...' })}</option>
              {getAvailableParents().map(parent => (
                <option key={parent.id} value={parent.id} style={{ paddingLeft: `${parent.depth * 20}px` }}>
                  {parent.title}
                </option>
              ))}
            </select>
            {parentRoles.length > 0 && (
              <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {t('menu.inheritsRoles', { roles: parentRoles.join(', '), defaultValue: 'Inherits roles: {{roles}}' })}
              </div>
            )}
          </div>

          {formData.type === 'item' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.menu.parent', { defaultValue: 'Parent item' })}</label>
                <select
                  value={formData.parentId || ''}
                  onChange={e =>
                    setFormData({
                      ...formData,
                      parentId: e.target.value ? parseInt(e.target.value) : null
                    })
                  }
                  className="input w-full"
                >
                  <option value="">{t('app.pleaseChoose', { defaultValue: 'Please choose...' })}</option>
                  {getAvailableParents().map(parent => (
                    <option key={parent.id} value={parent.id}>
                      {parent.title}
                    </option>
                  ))}
                </select>
                {parentRoles.length > 0 && (
                  <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t('menu.inheritsRoles', { roles: parentRoles.join(', '), defaultValue: 'Inherits roles: {{roles}}' })}
                  </div>
                )}
              </div>

              <div className="flex items-center space-x-4">
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="external"
                    checked={formData.external}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        external: e.target.checked,
                        path: e.target.checked ? '' : formData.path,
                        url: e.target.checked ? formData.url : ''
                      })
                    }
                    className="h-4 w-4 text-blue-600"
                  />
                  <label htmlFor="external" className="ml-2 text-sm text-gray-700">
                    {t('app.menu.externalLink', { defaultValue: 'External link' })}
                  </label>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="visible"
                    checked={formData.visible}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        visible: e.target.checked
                      })
                    }
                    className="h-4 w-4 text-blue-600"
                  />
                  <label htmlFor="visible" className="ml-2 text-sm text-gray-700">
                    {t('app.menu.visible', { defaultValue: 'Visible' })}
                  </label>
                </div>
              </div>

              <div className="col-span-2">
                {formData.external ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">URL *</label>
                    <input
                      type="url"
                      value={formData.url}
                      onChange={e => setFormData({ ...formData, url: e.target.value })}
                      className="input w-full"
                      placeholder="https://example.com"
                      required
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('app.menu.pathRequired', { defaultValue: 'Path *' })}</label>
                    <select
                      value={availableEntrypoints.some(ep => ep.path === formData.path) ? formData.path : '__custom__'}
                      onChange={e => {
                        if (e.target.value !== '__custom__') {
                          setFormData({ ...formData, path: e.target.value });
                        } else {
                          setFormData({ ...formData, path: '' });
                        }
                      }}
                      className="input w-full mb-2"
                    >
                      {[...new Set(availableEntrypoints.map(ep => ep.group))].map(group => (
                        <optgroup key={group} label={group}>
                          {availableEntrypoints
                            .filter(ep => ep.group === group)
                            .map(ep => (
                              <option key={ep.path} value={ep.path}>
                                {ep.label} ({ep.path})
                              </option>
                            ))}
                        </optgroup>
                      ))}
                      <option value="__custom__">{t('app.menu.customPath', { defaultValue: 'Custom path...' })}</option>
                    </select>
                    <input
                      type="text"
                      value={formData.path}
                      onChange={e => setFormData({ ...formData, path: e.target.value })}
                      className="input w-full"
                      placeholder="/example-path"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Icon</label>

                <IconSelector selectedIcon={formData.icon} onSelectIcon={icon => setFormData({ ...formData, icon })} />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
                  Component (optional)
                  <span className="ml-1 relative group">
                    <Info size={14} className="text-gray-400" />
                    <div
                      className="absolute left-0 -bottom-1 transform translate-y-full w-80 bg-gray-800 text-white text-xs p-2 rounded opacity-0
                      group-hover:opacity-100 transition-opacity z-10"
                    >
                      {t('app.menu.componentHint', {
                        defaultValue: 'The name of the React component to load for this path. Empty means the default router is used.'
                      })}
                    </div>
                  </span>
                </label>
                <input
                  type="text"
                  value={formData.component}
                  onChange={e => setFormData({ ...formData, component: e.target.value })}
                  className="input w-full"
                  placeholder={t('app.menu.componentPlaceholder', { defaultValue: 'e.g. pages/Users' })}
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t('app.menu.componentRouterHint', {
                    defaultValue: 'With a path alone the router looks up the matching route and loads its component. A component entry overrides that.'
                  })}
                </p>
              </div>
            </>
          )}

          <MenuRoleFields
            formData={formData}
            t={t}
            parentRoles={parentRoles}
            iconSearchTerm={iconSearchTerm}
            setIconSearchTerm={setIconSearchTerm}
            availableRoles={availableRoles}
            addRoleToForm={addRoleToForm}
            setFormData={setFormData}
          />
        </div>

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={resetForm} className="btn-secondary mr-2">
            {t('widget.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="submit" className="btn-primary flex items-center">
            <Save size={16} className="mr-2" />
            {t('widget.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </form>
    </div>
  );
}

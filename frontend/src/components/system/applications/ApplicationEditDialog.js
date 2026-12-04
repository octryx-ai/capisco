import React from 'react';
import { X } from 'lucide-react';
import { AppIcon } from '../../../appbuilder/utils/AppIcon';
import { DialogShell } from '../../ui';
import { appSlug } from '../../../appbuilder/utils/slug';

const inputCls = 'w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100';
const labelCls = 'block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1';

/** The create/edit dialog of an application: name, address, icon, description and the menu sections it shows. */
export function ApplicationEditDialog({ editing, setEditing, save, sections, toggleSection, translate, applications }) {
  return (
    <>
      <DialogShell onClose={() => setEditing(null)} width="42rem" labelledBy="applicationmanagement-dialog-title-2">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 id="applicationmanagement-dialog-title-2" className="text-base font-semibold text-gray-900">
              {editing.id ? 'Edit application' : 'New application'}
            </h2>
            <button onClick={() => setEditing(null)} className="btn-icon">
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Name *</label>
              <input className={inputCls} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Type</label>
              <select className={inputCls} value={editing.type} onChange={e => setEditing({ ...editing, type: e.target.value })}>
                <option value="BUILDER">Builder (pages built in App Builder)</option>
                <option value="MODULE">Module (built-in, coded)</option>
                <option value="EXTERNAL">External (linked application)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Description</label>
              <textarea className={inputCls} rows={2} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Icon (FontAwesome class)</label>
              <div className="flex items-center gap-2">
                <input
                  className={inputCls}
                  value={editing.icon}
                  placeholder="fas fa-shield-halved"
                  onChange={e => setEditing({ ...editing, icon: e.target.value })}
                />
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 dark:border-gray-700 shrink-0"
                  // Preview of the icon being edited: icon only, no text.
                  // eslint-disable-next-line house/background-needs-text-color
                  style={{ backgroundColor: `${editing.color || '#2563eb'}1a` }}
                >
                  <AppIcon icon={editing.icon} fallback="LayoutGrid" size={16} color={editing.color || '#2563eb'} />
                </div>
              </div>
            </div>
            <div>
              <label className={labelCls}>Color</label>
              <input
                type="color"
                className="h-9 w-16 border border-gray-300 rounded-md"
                value={editing.color || '#2563eb'}
                onChange={e => setEditing({ ...editing, color: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Address (English, used in page URLs)</label>
              <input
                className={inputCls}
                value={editing.slug}
                placeholder={appSlug({ name: editing.name })}
                title="Lower-case letters, digits and hyphens. Empty = derived from the name. Pages then open as /address/page."
                onChange={e => setEditing({ ...editing, slug: e.target.value })}
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">/{appSlug(editing)}/…</p>
            </div>
            {editing.type === 'EXTERNAL' ? (
              <div className="md:col-span-2">
                <label className={labelCls}>External URL</label>
                <input
                  className={inputCls}
                  value={editing.externalUrl}
                  placeholder="https://…"
                  onChange={e => setEditing({ ...editing, externalUrl: e.target.value })}
                />
              </div>
            ) : (
              <div className="md:col-span-2">
                <label className={labelCls}>Start page path</label>
                <input
                  className={inputCls}
                  value={editing.startPath}
                  placeholder="/sales/overview"
                  onChange={e => setEditing({ ...editing, startPath: e.target.value })}
                />
              </div>
            )}
            <div>
              <label className={labelCls}>Stages (comma-separated, empty = everywhere)</label>
              <input
                className={inputCls}
                value={editing.stages}
                placeholder="non-prod"
                title="Only on these installations (APP_STAGE), e.g. non-prod - elsewhere the application does not exist"
                onChange={e => setEditing({ ...editing, stages: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Visible for roles (comma-separated, empty = all)</label>
              <input className={inputCls} value={editing.roles} placeholder="" onChange={e => setEditing({ ...editing, roles: e.target.value })} />
            </div>
            <div className="flex items-end gap-4">
              <div>
                <label className={labelCls}>Sort order</label>
                <input type="number" className={inputCls} value={editing.sortOrder} onChange={e => setEditing({ ...editing, sortOrder: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 pb-2">
                <input type="checkbox" checked={editing.active} onChange={e => setEditing({ ...editing, active: e.target.checked })} />
                {translate('applications.active', 'Active')}
              </label>
              {editing.moduleId && (
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 pb-2">
                  <input type="checkbox" checked={editing.moduleEnabled} onChange={e => setEditing({ ...editing, moduleEnabled: e.target.checked })} />
                  {translate('applications.moduleEnabled', 'Module in operation')}
                </label>
              )}
            </div>
            {editing.moduleId && (
              <p className="md:col-span-2 text-xs text-gray-500 dark:text-gray-400">
                {translate(
                  'applications.moduleEnabledHint',
                  'Active only takes the tile off the start page. Switching the module out of ' +
                    "operation closes everything: menu, UI bundle and the module's own " +
                    'interfaces answer 404 - for administrators too. The way back is here.'
                )}
              </p>
            )}
            <div className="md:col-span-2">
              <label className={labelCls}>Menu sections of this application</label>
              <div className="grid grid-cols-2 gap-1 border border-gray-200 dark:border-gray-700 rounded-md p-3">
                {sections.map(s => {
                  const takenByOther = s.applicationId != null && s.applicationId !== editing.id;
                  return (
                    <label key={s.id} className={`flex items-center gap-2 text-sm ${takenByOther ? 'text-gray-500' : 'text-gray-700 dark:text-gray-200'}`}>
                      <input type="checkbox" disabled={takenByOther} checked={editing.sectionIds.includes(s.id)} onChange={() => toggleSection(s.id)} />
                      {s.title}
                      {takenByOther && <span className="text-[11px]">(assigned elsewhere)</span>}
                    </label>
                  );
                })}
                {sections.length === 0 && <span className="text-xs text-gray-500 dark:text-gray-400">No menu sections found.</span>}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-6">
            <button onClick={() => setEditing(null)} className="btn-secondary">
              Cancel
            </button>
            <button onClick={save} className="btn-primary">
              Save
            </button>
          </div>
        </div>
      </DialogShell>
    </>
  );
}

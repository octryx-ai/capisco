import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, ChevronDown, ChevronRight as ChevronRightIcon } from 'lucide-react';
import { AppIcon } from '../../../appbuilder/utils/AppIcon';

// Collapsible table card with the pages of one application (or of none); the rows come in as children.
const ApplicationPageGroup = ({ app, pageCount, open, onToggle, onAddPage, onCopy, children }) => {
  const { t } = useTranslation();
  return (
    <div className="cx-table-card abp-group">
      <div
        className="abp-group__head"
        data-open={open ? 'true' : 'false'}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
      >
        <div className="abp-group__title">
          {open ? <ChevronDown size={14} /> : <ChevronRightIcon size={14} />}
          {app ? (
            <>
              <span className="abp-group__icon"
                    // Icon tint square only - no text sits on it.
                    // eslint-disable-next-line house/background-needs-text-color
                    style={{ backgroundColor: `${app.color || '#2563eb'}1a` }}>
                <AppIcon icon={app.icon} fallback="LayoutDashboard" size={13} color={app.color || '#2563eb'} />
              </span>
              <span className="abp-group__name">{app.name}</span>
              {app.type !== 'BUILDER' && <span className="cx-badge cx-badge--sm">{app.type}</span>}
            </>
          ) : (
            <span className="abp-group__name abp-group__name--none">{t('builder.noApplication', { defaultValue: 'No application' })}</span>
          )}
          <span className="cx-badge cx-badge--sm">{pageCount}</span>
        </div>
        <span className="flex gap-2">
          {app && onCopy && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onCopy(app); }} className="cx-btn">
              {t('ownership.copy.button', { defaultValue: 'Copy to workspace' })}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAddPage(); }}
            className="cx-btn"
          >
            <Plus size={13} /> {t('builder.addPageHere', { defaultValue: 'Add page' })}
          </button>
        </span>
      </div>
      {open && (
      <div className="abp-group__body">
        <table className="cx-table abp-table">
          <colgroup>
            <col />
            <col style={{ width: 150 }} />
            <col style={{ width: 200 }} />
            <col style={{ width: 230 }} />
          </colgroup>
          <thead>
            <tr>
              <th>{t('builder.colName', { defaultValue: 'Name' })}</th>
              <th>{t('builder.colStatus', { defaultValue: 'Status' })}</th>
              <th>{t('builder.colApplication', { defaultValue: 'Application' })}</th>
              <th><span className="sr-only">{t('builder.colActions', { defaultValue: 'Actions' })}</span></th>
            </tr>
          </thead>
          <tbody>
            {pageCount === 0 ? (
              <tr>
                <td colSpan="4" className="abp-empty">
                  {t('builder.noPagesInApp', { defaultValue: 'No pages yet in this application.' })}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
};

export default ApplicationPageGroup;

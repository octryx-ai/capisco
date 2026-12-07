import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2, Save, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell, PageHeader } from '../ui';
import { CxEmpty, Notice } from '../ui/SettingsSection';
import { CalendarHoursEditor } from './CalendarHoursEditor';

/** Working calendars define the regional holidays and working days used to calculate deadlines. */
const WEEKDAYS = [
  ['MONDAY', 'Mo'],
  ['TUESDAY', 'Di'],
  ['WEDNESDAY', 'Mi'],
  ['THURSDAY', 'Do'],
  ['FRIDAY', 'Fr'],
  ['SATURDAY', 'Sa'],
  ['SUNDAY', 'So']
];

const EMPTY = { name: '', description: '', weekendDays: 'SATURDAY,SUNDAY', holidays: [], active: true };

const BusinessCalendarsPage = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [calendarList, setCalendarList] = useState([]);
  const [edited, setEdited] = useState(null);
  const [newHoliday, setNewHoliday] = useState('');
  const [hint, setHint] = useState(null);

  const load = useCallback(async () => {
    const r = await fetch(`${getBackendUrl()}/api/business-calendars`, { headers: { ...getApiHeaders() } });
    if (r.ok) setCalendarList(await r.json());
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    const fresh = !edited.id;
    const r = await fetch(`${getBackendUrl()}/api/business-calendars${fresh ? '' : `/${edited.id}`}`, {
      method: fresh ? 'POST' : 'PUT',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(edited)
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      setEdited(null);
      setHint(t('businessCalendars.saved', { defaultValue: 'Calendar saved' }));
      load();
    } else setHint(d.error || t('businessCalendars.saveFailed', { defaultValue: 'Could not save' }));
  };

  const remove = async k => {
    const r = await fetch(`${getBackendUrl()}/api/business-calendars/${k.id}`, { method: 'DELETE', headers: { ...getApiHeaders() } });
    if (r.ok) {
      setHint(t('businessCalendars.deleted', { defaultValue: 'Calendar deleted' }));
      load();
    }
  };

  const toggleWeekend = tag => {
    const now = (edited.weekendDays || '')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean);
    const fresh = now.includes(tag) ? now.filter(x => x !== tag) : [...now, tag];
    setEdited({ ...edited, weekendDays: fresh.join(',') });
  };

  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newHoliday)) return;
    const allEntries = [...(edited.holidays || [])];
    if (!allEntries.includes(newHoliday)) allEntries.push(newHoliday);
    allEntries.sort();
    setEdited({ ...edited, holidays: allEntries });
    setNewHoliday('');
  };

  const dayNames = k =>
    (k.weekendDays || '')
      .split(',')
      .filter(d => d.trim())
      .map(d => (WEEKDAYS.find(w => w[0] === d.trim()) || [null, d])[1]);

  return (
    <div className="cx-form-page">
      <PageHeader
        title={t('businessCalendars.title', { defaultValue: 'Business calendars' })}
        description={t('businessCalendars.subtitle', { defaultValue: 'Which days and hours count as working time. Deadlines and service targets use these.' })}
        count={calendarList.length}
      >
        <button type="button" onClick={() => setEdited({ ...EMPTY })} className="cx-btn cx-btn--primary">
          <Plus size={13} />
          {t('businessCalendars.new', { defaultValue: 'New calendar' })}
        </button>
      </PageHeader>

      {hint && (
        <Notice tone="info" onClose={() => setHint(null)} closeLabel={t('common.close', { defaultValue: 'Close' })}>
          {hint}
        </Notice>
      )}

      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table">
            <colgroup>
              <col style={{ width: '34%' }} />
              <col />
              <col style={{ width: '110px' }} />
              <col style={{ width: '100px' }} />
              <col style={{ width: '84px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{t('businessCalendars.name', { defaultValue: 'Name' })}</th>
                <th scope="col">{t('businessCalendars.weekend', { defaultValue: 'Non-working days' })}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  {t('businessCalendars.holidays', { defaultValue: 'Holidays' })}
                </th>
                <th scope="col">{t('businessCalendars.active', { defaultValue: 'Active' })}</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {calendarList.map(k => (
                <tr
                  key={k.id}
                  className="cx-row--link"
                  onClick={e => {
                    if (!e.target.closest('button')) setEdited({ ...k });
                  }}
                >
                  <td>
                    <span className="cx-table__name">{k.name}</span>
                    {k.description && (
                      <div className="cx-table__desc" title={k.description}>
                        {k.description}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="cx-chips">
                      {dayNames(k).map(d => (
                        <span key={d} className="cx-chip">
                          {d}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="tabular-nums" style={{ textAlign: 'right' }}>
                    {(k.holidays || []).length}
                  </td>
                  <td>
                    <span className={k.active ? 'cx-badge cx-badge--ok' : 'cx-badge'}>
                      {k.active ? t('adminSettings.state.active', { defaultValue: 'Active' }) : t('adminSettings.state.inactive', { defaultValue: 'Inactive' })}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="cx-table__actions">
                      <button
                        type="button"
                        onClick={() => setEdited({ ...k })}
                        className="cx-btn cx-btn--icon"
                        title={t('common.edit', { defaultValue: 'Edit' })}
                        aria-label={t('common.edit', { defaultValue: 'Edit' })}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(k)}
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        title={t('common.delete', { defaultValue: 'Delete' })}
                        aria-label={t('common.delete', { defaultValue: 'Delete' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
              {calendarList.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <CxEmpty title={t('businessCalendars.none', { defaultValue: 'No calendars yet' })}>
                      {t('businessCalendars.emptyHint', { defaultValue: 'Create a calendar to let workflow deadlines count working days.' })}
                    </CxEmpty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {edited && (
        <DialogShell onClose={() => setEdited(null)} width="32rem" labelledBy="businesscalendarspage-dialog-title">
          <div style={{ padding: '16px 20px' }}>
            <div className="flex justify-between items-center" style={{ marginBottom: '12px' }}>
              <h2 id="businesscalendarspage-dialog-title" className="cx-section__title">
                {edited.id ? t('businessCalendars.edit', { defaultValue: 'Edit calendar' }) : t('businessCalendars.new', { defaultValue: 'New calendar' })}
              </h2>
              <button type="button" className="cx-btn cx-btn--icon" onClick={() => setEdited(null)} aria-label={t('common.close', { defaultValue: 'Close' })}>
                <X size={14} />
              </button>
            </div>

            <div className="space-y-3">
              <label className="cx-field">
                <span className="cx-field__label">{t('businessCalendars.name', { defaultValue: 'Name' })}</span>
                <input value={edited.name} onChange={e => setEdited({ ...edited, name: e.target.value })} className="cx-input w-full" />
              </label>

              <label className="cx-field">
                <span className="cx-field__label">{t('common.description', { defaultValue: 'Description' })}</span>
                <input value={edited.description || ''} onChange={e => setEdited({ ...edited, description: e.target.value })} className="cx-input w-full" />
              </label>

              {/* The weekend as toggles, not as a text field: it is not Saturday
                  and Sunday everywhere, but you should not have to type it. */}
              <div className="cx-field">
                <span className="cx-field__label">{t('businessCalendars.weekend', { defaultValue: 'Non-working days' })}</span>
                <div
                  className="cx-seg"
                  role="group"
                  aria-label={t('businessCalendars.weekend', { defaultValue: 'Non-working days' })}
                  style={{ alignSelf: 'flex-start' }}
                >
                  {WEEKDAYS.map(([value, short]) => {
                    const an = (edited.weekendDays || '')
                      .split(',')
                      .map(x => x.trim())
                      .includes(value);
                    return (
                      <button key={value} type="button" aria-pressed={an} onClick={() => toggleWeekend(value)} style={{ minWidth: '36px' }}>
                        {short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <CalendarHoursEditor value={edited} onChange={next => setEdited({ ...edited, ...next })} />

              <div className="cx-field">
                <span className="cx-field__label">
                  {t('businessCalendars.holidays', { defaultValue: 'Holidays' })}
                  <span className="cx-muted" style={{ marginLeft: '4px' }}>
                    ({(edited.holidays || []).length})
                  </span>
                </span>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={newHoliday}
                    onChange={e => setNewHoliday(e.target.value)}
                    className="cx-input"
                    aria-label={t('businessCalendars.holidays', { defaultValue: 'Holidays' })}
                  />
                  <button type="button" onClick={addHoliday} className="cx-btn">
                    <Plus size={13} />
                    {t('businessCalendars.addHoliday', { defaultValue: 'Add' })}
                  </button>
                </div>
                <div className="cx-chips max-h-40 overflow-auto" style={{ marginTop: '4px' }}>
                  {(edited.holidays || []).map(tag => (
                    <span key={tag} className="cx-chip">
                      {tag}
                      <button
                        type="button"
                        className="cx-notice__close"
                        style={{ padding: 0 }}
                        aria-label={`${t('common.delete', { defaultValue: 'Delete' })} ${tag}`}
                        onClick={() => setEdited({ ...edited, holidays: edited.holidays.filter(x => x !== tag) })}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cx-switch-label">
                <input type="checkbox" checked={!!edited.active} onChange={e => setEdited({ ...edited, active: e.target.checked })} />
                {t('businessCalendars.activeHint', { defaultValue: 'Active' })}
              </label>
            </div>

            <div className="flex justify-end gap-2" style={{ marginTop: '16px' }}>
              <button type="button" onClick={() => setEdited(null)} className="cx-btn">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" onClick={save} className="cx-btn cx-btn--primary">
                <Save size={13} />
                {t('common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default BusinessCalendarsPage;

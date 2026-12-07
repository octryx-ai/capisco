import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { PolicyDefinition, ReopenRule, TargetDefinition } from './serviceTargetsApi';

interface PolicyEditorProps {
  name: string;
  isNew: boolean;
  definition: PolicyDefinition;
  calendars: string[];
  busy: boolean;
  error?: string | null;
  onSave: (name: string, definition: PolicyDefinition, note: string) => void;
  onCancel: () => void;
}

const RULES: ReopenRule[] = ['KEEP', 'CONTINUE', 'RESTART'];

/** One policy: its calendar and targets with working minutes, warning share and what reopening does. */
export const PolicyEditor: React.FC<PolicyEditorProps> = ({ name, isNew, definition, calendars, busy, error, onSave, onCancel }) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState(name);
  const [draft, setDraft] = useState<PolicyDefinition>(definition);
  const [note, setNote] = useState('');
  const set = (index: number, patch: Partial<TargetDefinition>) =>
    setDraft({ ...draft, targets: draft.targets.map((x, i) => (i === index ? { ...x, ...patch } : x)) });
  const ruleLabel = (r: ReopenRule) => t(`serviceTargets.reopen.${r}`, {
    defaultValue: r === 'KEEP' ? 'stays met' : r === 'CONTINUE' ? 'counts on' : 'starts again'
  });

  return (
    <div className="stp-editor">
      <div className="stp-editor__row">
        <label className="cx-field">
          <span className="cx-field__label">{t('serviceTargets.name', { defaultValue: 'Policy' })}</span>
          <input className="cx-input" value={title} disabled={!isNew} onChange={e => setTitle(e.target.value)} />
        </label>
        <label className="cx-field">
          <span className="cx-field__label">{t('serviceTargets.calendar', { defaultValue: 'Counts in' })}</span>
          <select className="cx-input" value={draft.calendar || ''} onChange={e => setDraft({ ...draft, calendar: e.target.value || null })}>
            <option value="">{t('serviceTargets.everyMinute', { defaultValue: 'every minute (24/7)' })}</option>
            {calendars.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <table className="stp-table">
        <thead>
          <tr>
            <th>{t('serviceTargets.key', { defaultValue: 'Key' })}</th>
            <th>{t('serviceTargets.label', { defaultValue: 'Target' })}</th>
            <th>{t('serviceTargets.minutes', { defaultValue: 'Working minutes' })}</th>
            <th>{t('serviceTargets.warn', { defaultValue: 'Warn at %' })}</th>
            <th>{t('serviceTargets.onReopen', { defaultValue: 'On reopen' })}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {draft.targets.map((x, i) => (
            <tr key={i}>
              <td><input aria-label={t('serviceTargets.key', { defaultValue: 'Key' })} value={x.key} onChange={e => set(i, { key: e.target.value })} /></td>
              <td><input aria-label={t('serviceTargets.label', { defaultValue: 'Target' })} value={x.label} onChange={e => set(i, { label: e.target.value })} /></td>
              <td><input aria-label={t('serviceTargets.minutes', { defaultValue: 'Working minutes' })} type="number" min={1} value={x.minutes}
                onChange={e => set(i, { minutes: Number(e.target.value) })} /></td>
              <td><input aria-label={t('serviceTargets.warn', { defaultValue: 'Warn at %' })} type="number" min={1} max={99} value={x.warnPercent ?? 80}
                onChange={e => set(i, { warnPercent: Number(e.target.value) })} /></td>
              <td>
                <select aria-label={t('serviceTargets.onReopen', { defaultValue: 'On reopen' })} value={x.onReopen || 'KEEP'}
                  onChange={e => set(i, { onReopen: e.target.value as ReopenRule })}>
                  {RULES.map(r => <option key={r} value={r}>{ruleLabel(r)}</option>)}
                </select>
              </td>
              <td>
                <button type="button" className="cx-btn cx-btn--icon" aria-label={t('serviceTargets.removeTarget', { defaultValue: 'Remove target' })}
                  onClick={() => setDraft({ ...draft, targets: draft.targets.filter((_, j) => j !== i) })}>
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="cx-btn" onClick={() => setDraft({ ...draft, targets: [...draft.targets,
        { key: draft.targets.length ? `target_${draft.targets.length + 1}` : 'response', label: '', minutes: 60, warnPercent: 80, onReopen: 'KEEP' }] })}>
        <Plus size={13} aria-hidden="true" /> {t('serviceTargets.addTarget', { defaultValue: 'Add target' })}
      </button>
      <label className="cx-field">
        <span className="cx-field__label">{t('serviceTargets.note', { defaultValue: 'What changed (kept with the version)' })}</span>
        <input className="cx-input" value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p className="stp-error" role="alert">{error}</p>}
      <div className="stp-editor__actions">
        <button type="button" className="cx-btn" disabled={busy} onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
        <button type="button" className="cx-btn cx-btn--primary" disabled={busy || !title.trim()} onClick={() => onSave(title.trim(), draft, note)}>
          {t('serviceTargets.save', { defaultValue: 'Save as new version' })}
        </button>
      </div>
    </div>
  );
};

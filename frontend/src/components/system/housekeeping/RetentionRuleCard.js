import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock, Loader2, Play, RotateCcw, Shield } from 'lucide-react';
import api from '../../../services/api';
import { useConfirm } from '../../../context/ConfirmContext';
import { HOUSEKEEPING_API as API } from './housekeepingApi';
import { num, ruleExplains, ruleTitle, unitWord, when, words } from './housekeepingText';

/**
 * One rule: what it keeps, what that costs now, and what it last did.
 * Each card owns its pending state, so touching one number does not grey out the whole list.
 */
export default function RetentionRuleCard({ rule, onChanged, onRan }) {
  const { t } = useTranslation();
  const T = words(t);
  const confirm = useConfirm();
  const [keep, setKeep] = useState(rule.keep);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  const changed = keep !== rule.keep;
  const belowMinimum = Number(keep) < rule.minimumKeep;

  // Asked once typing stops: each preview counts over a large table, so one per keystroke would waste scans.
  useEffect(() => {
    if (!rule.available || belowMinimum) { setPreview(null); return undefined; }
    // Counts can return out of order; the cancelled flag keeps an old answer from showing beside a newer setting.
    let cancelled = false;
    const timer = setTimeout(() => {
      api.get(`${API}/api/housekeeping/rules/${rule.id}/preview`, { params: { keep } })
        .then((r) => { if (!cancelled) setPreview(r.data); })
        .catch(() => { if (!cancelled) setPreview(null); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [rule.id, rule.available, keep, belowMinimum]);

  const save = async (patch) => {
    setBusy(true);
    setProblem(null);
    try {
      await api.post(`${API}/api/housekeeping/rules/${rule.id}`, null, { params: patch });
      onChanged();
    } catch (e) {
      setProblem(e?.response?.data?.message || T('housekeeping.saveFailed', 'Could not save.'));
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    const wouldRemove = preview?.wouldRemove ?? 0;
    // The confirmation names the row count, which is a question somebody can actually decline.
    const ok = rule.dryRun || wouldRemove === 0 || await confirm({
      title: ruleTitle(t, rule),
      message: T('housekeeping.runConfirm',
        'This removes {{rows}} rows now and cannot be undone.', { rows: num(wouldRemove) }),
      confirmText: T('housekeeping.runConfirmDo', 'Remove them'),
      danger: true
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api.post(`${API}/api/housekeeping/rules/${rule.id}/run`);
      onRan(r.data);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const last = rule.lastRun;

  return (
    <div className={`border rounded-md p-4 mb-3 ${rule.enabled
      ? 'border-gray-200 dark:border-gray-700' : 'border-gray-200 dark:border-gray-700 opacity-60'}
      bg-white dark:bg-gray-800`}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">{ruleTitle(t, rule)}</h3>
            {rule.id === 'audit-chain' && (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded
                bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                <Shield size={12} /> {T('housekeeping.sealed', 'sealed before removal')}
              </span>
            )}
            {rule.dryRun && (
              <span className="text-xs px-2 py-0.5 rounded
                bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                {T('housekeeping.reportingOnly', 'reporting only')}
              </span>
            )}
            {!rule.available && (
              <span className="text-xs px-2 py-0.5 rounded
                bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                {T('housekeeping.notHere', 'not in this installation')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{ruleExplains(t, rule)}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-gray-600 dark:text-gray-400">{T('housekeeping.keep', 'keep')}</span>
            <input
              type="number"
              min={rule.minimumKeep}
              value={keep}
              disabled={busy || !rule.available}
              onChange={(e) => setKeep(e.target.value)}
              className="input input-sm w-24 text-right"
            />
            <span className="text-gray-600 dark:text-gray-400 w-16">
              {unitWord(t, rule.unit)}
            </span>
          </label>
          <button
            type="button"
            onClick={() => save({ enabled: !rule.enabled })}
            disabled={busy}
            className="btn-secondary btn-sm"
          >
            {rule.enabled ? T('housekeeping.on', 'On') : T('housekeeping.off', 'Off')}
          </button>
        </div>
      </div>

      {/* The cost of the current setting, right now. */}
      <div className="mt-3 flex items-center gap-4 flex-wrap text-sm">
        {belowMinimum ? (
          <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
            <AlertTriangle size={14} />
            {T('housekeeping.belowMinimum',
              'at least {{count}} {{unit}} — below that it would throw away what just happened',
              { count: rule.minimumKeep, unit: unitWord(t, rule.unit) })}
          </span>
        ) : preview ? (
          <span className={preview.wouldRemove > 0
            ? 'text-amber-800 dark:text-amber-200' : 'text-gray-600 dark:text-gray-400'}>
            {preview.wouldRemove > 0
              ? T('housekeeping.wouldGo', '{{rows}} rows would go at this setting',
                  { rows: num(preview.wouldRemove) })
              : T('housekeeping.nothingToRemove', 'nothing to remove at this setting')}
          </span>
        ) : rule.available ? (
          <span className="text-gray-600 dark:text-gray-400">{T('housekeeping.counting', 'counting…')}</span>
        ) : null}

        {changed && !belowMinimum && (
          <button
            type="button"
            onClick={() => save({ keep: Number(keep) })}
            disabled={busy}
            className="btn-primary btn-sm"
          >
            {T('housekeeping.save', 'Save')}
          </button>
        )}
        {changed && (
          <button
            type="button"
            onClick={() => setKeep(rule.keep)}
            className="btn-link"
          >
            <RotateCcw size={12} className="inline mr-1" />{T('housekeeping.undo', 'cancel')}
          </button>
        )}

        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 ml-auto">
          <input
            type="checkbox"
            checked={rule.dryRun}
            disabled={busy}
            onChange={(e) => save({ dryRun: e.target.checked })}
          />
          {T('housekeeping.reportOnly', 'report only, remove nothing')}
        </label>

        <button
          type="button"
          onClick={runNow}
          disabled={busy || !rule.available || !rule.enabled}
          className="btn-secondary btn-sm gap-1"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          {T('housekeeping.runNow', 'Run now')}
        </button>
      </div>

      {problem && (
        <p className="mt-2 text-sm text-red-700 dark:text-red-300">{problem}</p>
      )}

      {/* Always shown, zero too: otherwise a rule that removed nothing looks like one that never runs. */}
      <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700
        text-xs text-gray-500 dark:text-gray-400 flex items-center gap-4 flex-wrap">
        <Clock size={12} />
        {last ? (
          <span>
            {T('housekeeping.lastRun', 'last run {{when}} — matched {{matched}}, removed {{removed}}',
              { when: when(last.at), matched: num(last.matched), removed: num(last.removed) })}
            {last.dryRun ? ` ${T('housekeeping.reportedOnly', '(reported only)')}` : ''}
            {last.problem ? ` — ${last.problem}` : ''}
          </span>
        ) : (
          <span>{T('housekeeping.neverRun', 'has not run yet')}</span>
        )}
        {rule.configured && (
          <span className="ml-auto">
            {T('housekeeping.setBy', 'set by {{who}} on {{when}}',
              { who: rule.updatedBy || T('housekeeping.somebody', 'somebody'), when: when(rule.updatedAt) })}
          </span>
        )}
        {!rule.configured && (
          <span className="ml-auto">{T('housekeeping.untouched', 'default — nobody has changed this')}</span>
        )}
      </div>
    </div>
  );
}

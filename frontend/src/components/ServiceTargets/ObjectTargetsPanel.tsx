import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { History } from 'lucide-react';
import { duration } from './serviceTargetsApi';
import type { ClockEvent, ClockView, ServiceTargetsApi } from './serviceTargetsApi';
import './serviceTargets.css';

interface ObjectTargetsPanelProps {
  api: ServiceTargetsApi;
  workspace: string | null;
  type: string;
  id: string;
  /** Heading; the default is "Service targets". */
  title?: string;
}

type Tone = 'ok' | 'warn' | 'bad' | 'muted';

/** The service targets of an object: each clock with its state, due time and working time left, and their history. */
export const ObjectTargetsPanel: React.FC<ObjectTargetsPanelProps> = ({ api, workspace, type, id, title }) => {
  const { t } = useTranslation();
  const [clocks, setClocks] = useState<ClockView[]>([]);
  const [history, setHistory] = useState<ClockEvent[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api.clocks(workspace, type, id).then(v => {
      setClocks(Array.isArray(v?.clocks) ? v.clocks : []);
      setHistory(Array.isArray(v?.history) ? v.history : []);
    }).catch(() => setClocks([]));
  }, [api, workspace, type, id]);
  if (!clocks.length) return null;

  const status = (c: ClockView): [string, Tone] => {
    if (c.state === 'MET') return c.breached ? [t('serviceTargets.state.metLate', { defaultValue: 'Met late' }), 'warn'] : [t('serviceTargets.state.met', { defaultValue: 'Met' }), 'ok'];
    if (c.breached) return [t('serviceTargets.state.breached', { defaultValue: 'Breached' }), 'bad'];
    if (c.state === 'PAUSED') return [t('serviceTargets.state.paused', { defaultValue: 'Paused' }), 'muted'];
    return c.warned ? [t('serviceTargets.state.atRisk', { defaultValue: 'At risk' }), 'warn'] : [t('serviceTargets.state.running', { defaultValue: 'Running' }), 'ok'];
  };
  const left = (c: ClockView) => {
    if (c.state === 'MET') return c.metAt ? new Date(c.metAt).toLocaleString() : '';
    if (c.remainingMinutes < 0) return t('serviceTargets.overdue', { defaultValue: '{{time}} overdue', time: duration(c.remainingMinutes) });
    if (c.breached && c.state === 'RUNNING') {
      return t('serviceTargets.overdueSince', { defaultValue: 'overdue since {{time}}', time: c.dueAt ? new Date(c.breachedAt || c.dueAt).toLocaleString() : '' });
    }
    const time = t('serviceTargets.left', { defaultValue: '{{time}} left', time: duration(c.remainingMinutes) });
    return c.state === 'PAUSED' ? `${time}${c.pausedReason ? ` · ${c.pausedReason}` : ''}` : `${time} · ${c.dueAt ? new Date(c.dueAt).toLocaleString() : ''}`;
  };

  return (
    <section className="obj-card stp-clocks" aria-label={t('serviceTargets.title', { defaultValue: 'Service targets' })}>
      <div className="stp-clocks__head">
        <h2 className="obj-card__title">{title || t('serviceTargets.title', { defaultValue: 'Service targets' })}</h2>
        <button type="button" className="btn-ghost btn-sm" aria-pressed={open} onClick={() => setOpen(!open)}>
          <History className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> {t('serviceTargets.history', { defaultValue: 'History' })}
        </button>
      </div>
      <ul className="stp-clocks__list">
        {clocks.map(c => {
          const [text, tone] = status(c);
          return (
            <li key={c.target}>
              <span className="stp-clocks__label">{c.label}</span>
              <span className={`stp-chip stp-chip--${tone}`}>{text}</span>
              <span className="stp-clocks__time">{left(c)}</span>
              <small className="obj-muted">{c.policy} v{c.policyVersion} · {duration(c.minutes)}{c.calendar ? ` · ${c.calendar}` : ''}</small>
            </li>
          );
        })}
      </ul>
      {open && (
        <ol className="stp-clocks__history">
          {history.map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <strong>{clocks.find(c => c.target === e.target)?.label || e.target}</strong>:{' '}
              {t(`serviceTargets.event.${e.kind}`, { defaultValue: e.kind.toLowerCase() })}{e.detail ? ` (${e.detail})` : ''}
              <span className="obj-muted"> · {e.actor || '-'} · {new Date(e.at).toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

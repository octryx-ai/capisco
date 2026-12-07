import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { CxDialog } from '../../ui/CxDialog';
import { HtmlOutcomePreview } from './HtmlOutcomePreview';
import type { ActionOutcome } from './moduleSectionModel';

const ActionsSlot = createContext<HTMLElement | null>(null);

/** Gives the panels below the element in the page header that takes their buttons. */
export const HeaderActionsProvider = ActionsSlot.Provider;

/** A panel's buttons in the page header next to the title; inline when the panel stands alone. */
export function HeaderActions({ children }: { children: ReactNode }) {
  const target = useContext(ActionsSlot);
  if (target) return createPortal(children, target);
  return <div className="msg-inline-actions">{children}</div>;
}

export { CxIconButton as IconAction, CxBadge as StatusBadge, CxTableCard as TableCard } from '../../ui/CxTable';

/** A server time as a short local date and time; a dash when there is none. */
export const formatTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
};

/** True when an outcome carries more than one line and needs a dialog instead of a toast. */
export const needsDialog = (outcome: ActionOutcome) => outcome.html != null || outcome.preview != null || (outcome.details || []).length > 0;

/** Reports a short outcome as a toast. */
export const toastOutcome = (outcome: ActionOutcome, fallbackOk: string, fallbackFailed: string) => {
  const message = outcome.message || (outcome.ok ? fallbackOk : fallbackFailed);
  if (outcome.ok) toast.success(message);
  else toast.error(message);
};

/** An outcome with a preview or detail lines, shown in a small dialog. */
export function OutcomeDialog({ title, outcome, onClose }: { title: string; outcome: ActionOutcome; onClose: () => void }) {
  const { t } = useTranslation();
  const message = outcome.message || (outcome.ok
    ? t('messaging.actionDone', { defaultValue: 'Done.' })
    : t('messaging.actionFailed', { defaultValue: 'The action failed.' }));
  return (
    <CxDialog title={title} size={outcome.html != null ? "lg" : "md"} onClose={onClose}
              footer={<button type="button" className="cx-btn cx-btn--primary" onClick={onClose}>{t('common.close', { defaultValue: 'Close' })}</button>}>
      {(outcome.message || outcome.html == null || !outcome.ok) && <p className={outcome.ok ? 'msg-outcome' : 'msg-outcome msg-outcome--error'} role={outcome.ok ? 'status' : 'alert'}>{message}</p>}
      {outcome.html != null && <HtmlOutcomePreview html={outcome.html} />}
      {outcome.preview != null && <pre className="msg-preview">{outcome.preview}</pre>}
      {(outcome.details || []).length > 0 && (
        <ul className="msg-details">{outcome.details.map(line => <li key={line}>{line}</li>)}</ul>
      )}
    </CxDialog>
  );
}

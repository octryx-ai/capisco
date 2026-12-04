import React from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle } from 'lucide-react';
import { useHelpPanel, HELP_PANEL_ID } from './HelpState';

/** The "?" in the header. It looks like its neighbours and says whether the panel is open. */
export default function HelpButton({ className = '' }: { className?: string }) {
  const panel = useHelpPanel();
  const { t } = useTranslation();
  if (!panel) return null;
  const label = t('help.title', { defaultValue: 'Help' });
  return (
    <button
      type="button"
      ref={panel.registerTrigger}
      onClick={panel.toggle}
      aria-label={label}
      title={label}
      aria-expanded={panel.open}
      aria-controls={panel.open ? HELP_PANEL_ID : undefined}
      className={className || 'p-2 rounded text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}
    >
      <HelpCircle size={20} />
    </button>
  );
}

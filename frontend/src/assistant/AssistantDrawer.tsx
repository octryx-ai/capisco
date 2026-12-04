import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { X, Maximize2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAssistant } from './AssistantState';
import AssistantChat from './AssistantChat';
export default function AssistantDrawer() {
  const a = useAssistant(),
    navigate = useNavigate(),
    { t } = useTranslation();
  return (
    <Dialog open={a.open} onClose={a.close} className="relative z-[3000]">
      <div className="fixed inset-0 bg-black/45" aria-hidden="true" />
      <div className="fixed inset-0 flex justify-end">
        {/* eslint-disable-next-line house/no-loose-chrome -- This is a floating modal drawer, above its backdrop. */}
        <DialogPanel className="w-full max-w-xl h-full flex flex-col bg-[var(--apb-surface)] text-[var(--apb-text)] shadow-xl border-l border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
            <DialogTitle className="font-semibold">{t('assistant.title')}</DialogTitle>
            <div className="flex gap-2">
              <button
                type="button"
                className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label={t('assistant.fullPage')}
                onClick={() => {
                  a.close();
                  navigate('/assistant');
                }}
              >
                <Maximize2 size={18} />
              </button>
              <button type="button" className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800" aria-label={t('assistant.close')} onClick={a.close}>
                <X size={18} />
              </button>
            </div>
          </div>
          <AssistantChat />
        </DialogPanel>
      </div>
    </Dialog>
  );
}

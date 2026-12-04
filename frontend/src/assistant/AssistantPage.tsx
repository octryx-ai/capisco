import { useTranslation } from 'react-i18next';
import { useAssistant } from './AssistantState';
import AssistantChat from './AssistantChat';
export default function AssistantPage() {
  const { t } = useTranslation(),
    a = useAssistant();
  if (!a.capabilities) return <p role="status">{t('assistant.loading')}</p>;
  if (!a.visible) return <p role="alert">{t('assistant.accessDenied')}</p>;
  return (
    <section
      className="max-w-5xl mx-auto bg-[var(--apb-surface)] text-[var(--apb-text)] border border-gray-200 dark:border-gray-700 rounded-[var(--apb-radius)] flex
        flex-col"
      style={{ height: 'calc(100vh - 180px)', minHeight: 400 }}
    >
      <h1 className="text-lg font-semibold p-4 border-b border-gray-200 dark:border-gray-700">{t('assistant.title')}</h1>
      <AssistantChat />
    </section>
  );
}

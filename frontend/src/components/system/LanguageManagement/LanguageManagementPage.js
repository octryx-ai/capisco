import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageOverview from './LanguageOverview';
import TranslationManager from './TranslationManager';
import GlossaryManager from './GlossaryManager';
import ImportExportTranslations from './ImportExportTranslations';
import { PageHeader } from '../../ui';
import { CxTabs } from '../../ui/SettingsSection';

/**
 * Language management: registered languages and their synchronisation, texts per language, the machine translator's
 * glossary, and import/export. English is the source of every other language, and texts register themselves, so there
 * are no keys or namespaces to maintain.
 */
const LanguageManagementPage = () => {
  const { t } = useTranslation();
  // A link can open a tab with a language and a search: ?tab=translations&lang=de&q=help.tickets (the help editor does).
  const [params] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => (params.get('tab') === 'translations' ? 'translations' : 'languages'));

  const tabs = [
    { id: 'languages', label: t('languageAdmin.tab.languages', { defaultValue: 'Languages' }) },
    { id: 'translations', label: t('languageAdmin.tab.translations', { defaultValue: 'Translations' }) },
    { id: 'glossary', label: t('languageAdmin.tab.glossary', { defaultValue: 'Glossary' }) },
    { id: 'import-export', label: t('languageAdmin.tab.importExport', { defaultValue: 'Import/Export' }) },
  ];

  const renderActive = () => {
    switch (activeTab) {
      case 'translations': return <TranslationManager initialLanguage={params.get('lang') || ''} initialQuery={params.get('q') || ''} />;
      case 'glossary': return <GlossaryManager />;
      case 'import-export': return <ImportExportTranslations />;
      default: return <LanguageOverview />;
    }
  };

  return (
    <div className="cx-form-page" style={{ gap: 0 }}>
      <PageHeader
        title={t('languageAdmin.title', { defaultValue: 'Language management' })}
        description={t('languageAdmin.description', { defaultValue: 'Manage registered UI languages, translations, glossary terms, and import/export.' })}
      />
      <CxTabs
        idBase="language-management"
        label={t('languageAdmin.title', { defaultValue: 'Language management' })}
        tabs={tabs}
        active={activeTab}
        onChange={setActiveTab}
      />
      <div id="language-management-panel" role="tabpanel" aria-labelledby={`language-management-tab-${activeTab}`}>
        {renderActive()}
      </div>
    </div>
  );
};

export default LanguageManagementPage;

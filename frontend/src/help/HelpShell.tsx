import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { HelpCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout/Layout';
import { useInstanceDesign, instanceDesignStyle } from '../components/Layout/instanceDesign';
import ThemeToggle from '../components/common/ThemeToggle';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import capiscoLogo from '../assets/capisco-logo.png';
// The header colours of the instance design live with the workbench presentation.
import '../appbuilder/workbenchPresentation.css';

/**
 * The frame around /help and /help/<slug> for readers: the instance header, the way back, theme and language, nothing
 * else. An administrator keeps the platform around it, because the next step from there is the help editor.
 */
export default function HelpShell() {
  const auth = useAuth() as any;
  if (auth?.hasRole?.('ADMIN')) return <Layout />;
  return <HelpReaderFrame />;
}

export function HelpReaderFrame() {
  const { t } = useTranslation();
  const design = useInstanceDesign();
  return (
    <div style={instanceDesignStyle(design)} data-testid="help-reader-frame"
         className="apb-instance-shell flex flex-col min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <header className="apb-shell-header bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 sm:px-6" style={{ minHeight: '57px' }}>
          <Link to="/" className="flex items-center gap-2 flex-shrink-0" aria-label={t('help.toStart', { defaultValue: 'To the start page' })}
                title={t('help.toStart', { defaultValue: 'To the start page' })}>
            <img src={capiscoLogo} alt="" width="48" height="32" style={{ width: 48, height: 32, objectFit: 'contain' }} />
          </Link>
          <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', margin: '14px 0', background: 'currentColor', opacity: 0.25 }} />
          <span className="flex items-center gap-2 flex-1 min-w-0" style={{ fontWeight: 600 }}>
            <HelpCircle size={16} aria-hidden="true" />
            <span className="truncate">{t('help.title', { defaultValue: 'Help' })}</span>
          </span>
          <ThemeToggle />
          <LanguageSwitcher className="mr-1" />
        </div>
      </header>
      <main className="flex-1 p-3 sm:p-6">
        <Outlet />
      </main>
    </div>
  );
}

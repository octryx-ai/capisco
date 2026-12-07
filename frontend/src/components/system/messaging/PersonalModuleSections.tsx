import { useTranslation } from 'react-i18next';
import '../../ui/capisco.css';
import '../../ui/capisco-forms.css';
import './messaging.css';
import { ModuleSectionView } from './ModuleSectionView';
import { useModuleSections } from './useModuleSections';

/** The personal settings installed modules offer every user, e.g. their own mail signature; nothing when none. */
export default function PersonalModuleSections() {
  const { t } = useTranslation();
  const { sections } = useModuleSections('self');
  if (sections.length === 0) return null;
  return (
    <section className="msg-stack" aria-label={t('messaging.personalSettings', { defaultValue: 'Settings of installed modules' })}>
      {sections.map(section => (
        <ModuleSectionView key={section.id} section={section} />
      ))}
    </section>
  );
}

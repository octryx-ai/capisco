import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ModuleSectionView } from './ModuleSectionView';
import type { ModuleSection } from './moduleSectionModel';

/** The screens of one module group (one tab), with a list to pick the screen on the left. */
export function ModuleSectionsPanel({ sections }: { sections: ModuleSection[] }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(sections[0]?.id);
  const current = sections.find(s => s.id === active) || sections[0];
  if (!current) return null;
  return (
    <div className="msg-sections">
      <nav className="msg-sections__nav" aria-label={t('messaging.moduleScreens', { defaultValue: 'Screens' })}>
        {sections.map(section => (
          <button key={section.id} type="button" className="msg-sections__item"
                  aria-current={section.id === current.id ? 'page' : undefined} onClick={() => setActive(section.id)}>
            {section.label}
          </button>
        ))}
      </nav>
      <div className="msg-sections__body">
        <ModuleSectionView key={current.id} section={current} />
      </div>
    </div>
  );
}

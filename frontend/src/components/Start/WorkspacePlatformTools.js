import React from 'react';
import { ChevronRight, Wrench } from 'lucide-react';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { menuLabel } from '../Layout/menuText';

export default function WorkspacePlatformTools({ translate, platformSections, effectiveToolSection, setActiveToolSection, openTool }) {
  return (
    <section className="cs-platform-band" aria-labelledby="cs-platform-label">
      <div className="cs-platform-head">
        <h2 className="cs-label" id="cs-platform-label" style={{ margin: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '.06em', fontFamily: 'inherit' }}>
            <Wrench size={12} />
            {translate('shell.platformTools', 'Platform & Build')}
          </span>
        </h2>
        <div className="cs-platform-pills" role="tablist" aria-label={translate('shell.platformTools', 'Platform & Build')}>
          {platformSections.map((section) => {
            const isOpen = effectiveToolSection === 'all' || effectiveToolSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                aria-selected={isOpen}
                className="cs-pill-tab"
                data-active={isOpen || undefined}
                onClick={() => setActiveToolSection((cur) => (cur === section.id ? null : section.id))}
              >
                <span>{section.title}</span>
                <small>{section.items.length}</small>
              </button>
            );
          })}
        </div>
      </div>

      {effectiveToolSection && (
        <div className="cs-platform-drawer">
          {platformSections
            .filter((s) => effectiveToolSection === 'all' || s.id === effectiveToolSection)
            .map((section) => (
              <div key={section.id} className="cs-platform-group">
                {effectiveToolSection === 'all' && <div className="cs-platform-group-title">{section.title}</div>}
                <div className="cs-platform-grid">
                  {section.items.map((item) => {
                    const label = menuLabel(translate, item);
                    return (
                      <button key={item.id ?? item.path} type="button" className="cs-tool-link" onClick={() => openTool(item.path)}>
                        {item.icon ? <AppIcon icon={item.icon} fallback="Wrench" size={14} /> : <Wrench size={14} />}
                        <span>{label}</span>
                        <ChevronRight size={13} className="cs-tool-chev" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}

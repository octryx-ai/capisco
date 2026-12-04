import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import type { Revision } from '../types';

/** The revision picker in the toolbar; choosing a revision restores it. */
export const RevisionMenu: React.FC<{
  currentRevision: Revision | null;
  onSelectRevision: (revision: Revision) => void;
}> = ({ currentRevision, onSelectRevision }) => {
  const { t } = useTranslation();
  const revisions = useAppBuilderStore((state) => state.revisions);
  const revisionOpen = useAppBuilderStore((state) => state.isRevisionDropdownOpen);
  const setRevisionOpen = useAppBuilderStore((state) => state.setRevisionDropdownOpen);

  return (
    <div className="ab-rev-wrap">
      <button
        type="button"
        className="ab-btn ab-btn-mono"
        onClick={() => setRevisionOpen(!revisionOpen)}
        aria-expanded={revisionOpen}
      >
        <span>{t('editor.revisionLabel', { defaultValue: 'Rev {{id}}', id: currentRevision?.id || 'draft' })}</span>
        <ChevronDown size={13} />
      </button>

      {revisionOpen && (
        <div className="ab-rev-menu" role="menu">
          {revisions.map((revision) => (
            <button
              type="button"
              role="menuitem"
              key={revision.id}
              className="ab-rev-item"
              data-active={currentRevision?.id === revision.id || undefined}
              onClick={() => onSelectRevision(revision)}
            >
              <span>{revision.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

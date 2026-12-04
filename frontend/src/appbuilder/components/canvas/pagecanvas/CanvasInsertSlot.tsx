import React from 'react';
import { useTranslation } from 'react-i18next';
import { PlusSquare } from 'lucide-react';
import { SECTION_BLUEPRINTS, SectionBlueprint, blueprintText } from '../../../constants/starterBlueprints';
import { BlueprintIcon } from './BlueprintIcon';

interface CanvasInsertSlotProps {
  isOpen: boolean;
  /** While a palette item is dragged the slot fades and lets the drop through. */
  isDraggingPaletteItem: boolean;
  onToggle: () => void;
  onAddBlank: () => void;
  onInsertBlueprint: (blueprint: SectionBlueprint) => void;
}

/** "Insert container" button between sections, with a popover offering a blank container or a section blueprint. */
export const CanvasInsertSlot: React.FC<CanvasInsertSlotProps> = ({
  isOpen,
  isDraggingPaletteItem,
  onToggle,
  onAddBlank,
  onInsertBlueprint
}) => {
  const { t } = useTranslation();
  return (
    <div
      className="ab-insert-slot"
      style={{
        pointerEvents: isDraggingPaletteItem ? 'none' : 'auto',
        opacity: isDraggingPaletteItem ? 0.35 : 1,
      }}
    >
      <button
        type="button"
        className="add-container-button ab-insert-btn"
        data-open={isOpen || undefined}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <PlusSquare size={14} />
        <span>{t('editor.insertContainer', { defaultValue: 'Insert container' })}</span>
      </button>

      {isOpen && (
        <div className="ab-insert-popover" onClick={(e) => e.stopPropagation()}>
          <div className="ab-insert-pop-head">
            <span>{t('editor.chooseSectionBlueprint', { defaultValue: 'Insert section or blueprint' })}</span>
            <button
              type="button"
              className="ab-btn"
              style={{ height: 22, padding: '0 8px', fontSize: '11px' }}
              onClick={onAddBlank}
            >
              {t('editor.blankContainer', { defaultValue: 'Blank container' })}
            </button>
          </div>
          <div className="ab-insert-grid">
            {SECTION_BLUEPRINTS.map((bp) => (
              <button
                key={bp.id}
                type="button"
                className="ab-insert-card"
                onClick={() => onInsertBlueprint(bp)}
              >
                <span className="ab-insert-card-icon"><BlueprintIcon icon={bp.icon} /></span>
                <span className="ab-insert-card-copy">
                  <span className="ab-insert-card-title">{blueprintText(t as any, bp, 'name')}</span>
                  <span className="ab-insert-card-desc">{blueprintText(t as any, bp, 'description')}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

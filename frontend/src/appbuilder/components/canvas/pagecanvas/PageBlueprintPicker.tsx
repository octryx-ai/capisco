import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { PAGE_BLUEPRINTS, PageBlueprint, blueprintText } from '../../../constants/starterBlueprints';
import { BlueprintIcon } from './BlueprintIcon';

interface PageBlueprintPickerProps {
  /** Highlights the area while a palette item is dragged over the empty canvas. */
  dropActive: boolean;
  onApply: (blueprint: PageBlueprint) => void;
}

/** Empty page in the editor: starter page blueprints, or drop a widget onto the canvas. */
export const PageBlueprintPicker: React.FC<PageBlueprintPickerProps> = ({ dropActive, onApply }) => {
  const { t } = useTranslation();
  return (
    <div
      className="ab-empty-workshop"
      data-drop-active={dropActive || undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ab-empty-eyebrow">
        <Sparkles size={13} />
        <span>{t('editor.starterBlueprints', { defaultValue: 'Starter Blueprints' })}</span>
      </div>
      <h2 className="ab-empty-title">
        {t('editor.canvasEmptyTitle', { defaultValue: 'Start from an operational layout or drag widgets onto the canvas' })}
      </h2>
      <p className="ab-empty-sub">
        {t('editor.canvasEmptyHint', { defaultValue: 'Drag components onto the canvas or add a container' })}
      </p>
      <div className="ab-bp-grid">
        {PAGE_BLUEPRINTS.map((bp) => (
          <button
            key={bp.id}
            type="button"
            className="ab-bp-card"
            onClick={() => onApply(bp)}
          >
            <div className="ab-bp-card-top">
              <span className="ab-bp-icon"><BlueprintIcon icon={bp.icon} /></span>
              <span className="ab-tree-pill">{bp.badge}</span>
            </div>
            <div className="ab-bp-name">{blueprintText(t as any, bp, 'name')}</div>
            <div className="ab-bp-desc">{blueprintText(t as any, bp, 'description')}</div>
          </button>
        ))}
      </div>
    </div>
  );
};

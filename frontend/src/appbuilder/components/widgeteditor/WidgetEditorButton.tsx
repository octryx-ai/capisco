import React, { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutPanelTop } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import type { ContainerComponent } from '../../types';
import { offersWidgetEditor, tileSource } from './model/source';

const WidgetEditorDialog = lazy(() => import('./WidgetEditorDialog'));

interface Props {
  component: ContainerComponent;
  containerId: string;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  datasets?: any[];
}

/**
 * "Edit tile" in a data tile's properties: opens the widget editor (data, display, preview in one window). A
 * double-click on the tile in the canvas opens the same editor (WidgetEditorHost).
 */
export const WidgetEditorButton: React.FC<Props> = ({ component, containerId, onUpdateComponent, datasets }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const storeDatasets = useAppBuilderStore(s => s.datasets);
  const kind = useAppBuilderStore(s => tileSource(component, s.pageQueries).kind);
  if (!offersWidgetEditor(component.type)) return null;
  const hint = kind === 'fields' ? t('widgetEditor.open.fields', { defaultValue: 'Built from fields - no SQL needed.' })
    : kind === 'sql' || kind === 'own' ? t('widgetEditor.open.sql', { defaultValue: 'Reads hand-written SQL.' })
    : kind === 'none' ? t('widgetEditor.open.none', { defaultValue: 'Choose the data with a few clicks - SQL stays possible for experts.' })
    : t('widgetEditor.open.other', { defaultValue: 'Reads a query of the page.' });
  return (
    <div className="apb-cb-open">
      <button type="button" className="apb-cb-btn" onClick={() => setOpen(true)}>
        <LayoutPanelTop size={14} aria-hidden="true" /> {t('widgetEditor.open.button', { defaultValue: 'Edit tile' })}
      </button>
      <span className="apb-prop-field__hint">{hint}</span>
      {open && (
        <Suspense fallback={null}>
          <WidgetEditorDialog component={component} containerId={containerId} onUpdateComponent={onUpdateComponent}
            datasets={(datasets && datasets.length ? datasets : storeDatasets) || []} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

export default WidgetEditorButton;

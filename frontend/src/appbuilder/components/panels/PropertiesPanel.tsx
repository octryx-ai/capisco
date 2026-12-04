import React from 'react';
import './PropertiesPanel.css';
import { useTranslation } from 'react-i18next';
import { Container, ContainerComponent as IContainerComponent } from '../../types';
import { PropsHeader } from './properties/PropsHeader';
import { MultiSelectionBox, AlignmentMode, BatchResizeProps } from './properties/MultiSelectionBox';
import { WidgetProperties } from './properties/WidgetProperties';
import { ContainerProperties } from './properties/container/ContainerProperties';

interface PropertiesPanelProps {
  selectedContainer: Container | null;
  selectedComponent: { component: IContainerComponent, containerId: string } | null;
  selectedComponentsList: Array<{ component: IContainerComponent, containerId: string }>;
  layouts: any[];
  datasets: any[];
  dataSources: any[];
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<IContainerComponent>) => void;
  onMinimize: () => void;
  canAlignSelection?: boolean;
  alignmentDisabledReason?: string | null;
  onAlignComponents?: (mode: AlignmentMode) => void;
  batchResize?: BatchResizeProps | null;
  onOpenFocusEditor?: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ 
  selectedContainer,
  selectedComponent,
  selectedComponentsList,
  layouts,
  datasets,
  dataSources,
  onUpdateContainer,
  onUpdateComponent,
  onMinimize,
  canAlignSelection = false,
  alignmentDisabledReason,
  onAlignComponents,
  batchResize,
  onOpenFocusEditor
}) => {
  const { t } = useTranslation();
  const multiSelectionCount = selectedComponentsList.length;

  const multiSelectionBox = (
    <MultiSelectionBox count={multiSelectionCount} canAlign={canAlignSelection}
      disabledReason={alignmentDisabledReason} onAlign={onAlignComponents} batchResize={batchResize} />
  );

  // When no component is selected, show the default panel
  if (!selectedContainer && !selectedComponent) {
    return (
      <div className="properties-panel-empty apb-props">
        <div className="apb-props__top">
          <PropsHeader name={t('properties.title', { defaultValue: 'Properties' })} onMinimize={onMinimize} />
        </div>
        <div className="apb-props__body">
          {multiSelectionBox}
          <p className="apb-prop-note">{t('properties.noSelection', { defaultValue: 'No component selected' })}</p>
        </div>
      </div>
    );
  }

  // Container properties
  if (selectedContainer && !selectedComponent) {
    return <ContainerProperties container={selectedContainer} onUpdateContainer={onUpdateContainer} onMinimize={onMinimize}
      selectionBox={multiSelectionBox} />;
  }

  if (selectedComponent) {
    return (
      <WidgetProperties selectedComponent={selectedComponent} multiSelectionCount={multiSelectionCount}
        datasets={datasets} dataSources={dataSources} onUpdateContainer={onUpdateContainer}
        onUpdateComponent={onUpdateComponent} onMinimize={onMinimize} canAlignSelection={canAlignSelection}
        alignmentDisabledReason={alignmentDisabledReason} onAlignComponents={onAlignComponents}
        batchResize={batchResize}
        onOpenFocusEditor={onOpenFocusEditor} />
    );
  }

  return null;
};

import React from 'react';
import { Box } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Container } from '../../../../types';
import { PropsFrame } from '../PropsFrame';
import { PropsHeader } from '../PropsHeader';
import { ContainerAccessSection } from './ContainerAccessSection';
import { ContainerLayoutSection } from './ContainerLayoutSection';
import { GridBehaviourSection } from './GridBehaviourSection';
import { LookSection, RepeatSection } from './LookRepeatSection';
import { PresentationSection } from './PresentationSection';
import { StickySection } from './StickySection';
import { TabsDetailsSection } from './TabsDetailsSection';
import { FreeGridSection } from '../../../../freegrid/FreeGridSection';
import { isFreeGrid } from '../../../../freegrid/model';

/**
 * The properties of a container, in the frame of the widget panel: header,
 * search, then cards - layout first (open), the settings of the chosen layout
 * type, look, repetition, presentation, and who sees it.
 */
export const ContainerProperties: React.FC<{
  container: Container;
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onMinimize: () => void;
  /** The align/distribute box while several widgets are selected. */
  selectionBox?: React.ReactNode;
}> = ({ container, onUpdateContainer, onMinimize, selectionBox }) => {
  const { t } = useTranslation();
  const update = (updates: Partial<Container>) => onUpdateContainer(container.id, updates);
  const type = container.layoutType || 'absolute-grid';
  const section = { container, update };
  return (
    <PropsFrame
      header={
        <PropsHeader icon={<Box size={16} />} name={t('properties.panel.container', { defaultValue: 'Container' })} id={container.id} onMinimize={onMinimize} />
      }
    >
      {selectionBox}
      <ContainerLayoutSection {...section} />
      {type === 'absolute-grid' && (isFreeGrid(container) ? <FreeGridSection {...section} /> : <GridBehaviourSection {...section} />)}
      {type === 'columns' && <TabsDetailsSection {...section} />}
      <LookSection {...section} />
      <RepeatSection {...section} />
      <PresentationSection {...section} />
      <StickySection {...section} />
      <ContainerAccessSection {...section} />
    </PropsFrame>
  );
};

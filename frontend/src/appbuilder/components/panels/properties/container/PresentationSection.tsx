import React from 'react';
import { PanelRightOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection } from '../../../props';
import type { ContainerSectionProps } from './containerTypes';

/** In the page flow, or a drawer opened by a row action / event with the container id. */
export const PresentationSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const drawer = container.presentation === 'drawer';
  return (
    <PropSection
      id="container.presentation"
      icon={<PanelRightOpen />}
      title={t('editor.containerPresentation', { defaultValue: 'Presentation' })}
      summary={
        drawer
          ? [
              t('props.container.summaryDrawer', { defaultValue: 'Side panel' }),
              container.drawerSide === 'left' ? t('editor.drawerSideLeft', { defaultValue: 'Left' }) : t('editor.drawerSideRight', { defaultValue: 'Right' }),
              container.drawerWidth ? `${container.drawerWidth} px` : ''
            ]
              .filter(Boolean)
              .join(' · ')
          : t('props.container.summaryInFlow', { defaultValue: 'In the page flow' })
      }
    >
      <PropField
        label={t('editor.containerPresentation', { defaultValue: 'Presentation' })}
        hint={
          drawer
            ? t('editor.drawerHelp', {
                defaultValue:
                  'Opened by a grid row action (drawerId) or an event handler showDrawer with this container id: {{id}}. Widgets inside read the opening data as {{example}}.',
                id: container.id,
                example: '{{drawer.<field>}}',
                interpolation: { escapeValue: false }
              })
            : undefined
        }
      >
        <select value={drawer ? 'drawer' : 'normal'} onChange={event => update({ presentation: event.target.value === 'drawer' ? 'drawer' : undefined })}>
          <option value="normal">{t('editor.presentationNormal', { defaultValue: 'Normal (in the page flow)' })}</option>
          <option value="drawer">{t('editor.presentationDrawer', { defaultValue: 'Drawer (side panel, opened by an event)' })}</option>
        </select>
      </PropField>
      {drawer && (
        <>
          <PropField
            label={t('editor.drawerTitle', {
              defaultValue: 'Drawer title (t: key and bindings such as {{example}} allowed)',
              example: '{{drawer.<field>}}',
              interpolation: { escapeValue: false }
            })}
          >
            <input type="text" value={container.drawerTitle || ''} onChange={event => update({ drawerTitle: event.target.value || undefined })} />
          </PropField>
          <PropRow>
            <PropField label={t('props.container.drawerWidth', { defaultValue: 'Width (default 520)' })} unit="px">
              <input
                type="number"
                min={280}
                max={1600}
                value={container.drawerWidth ?? ''}
                onChange={event => update({ drawerWidth: event.target.value.trim() || undefined })}
              />
            </PropField>
            <PropField label={t('editor.drawerSide', { defaultValue: 'Side' })}>
              <select
                value={container.drawerSide === 'left' ? 'left' : 'right'}
                onChange={event => update({ drawerSide: event.target.value === 'left' ? 'left' : undefined })}
              >
                <option value="right">{t('editor.drawerSideRight', { defaultValue: 'Right' })}</option>
                <option value="left">{t('editor.drawerSideLeft', { defaultValue: 'Left' })}</option>
              </select>
            </PropField>
          </PropRow>
        </>
      )}
    </PropSection>
  );
};

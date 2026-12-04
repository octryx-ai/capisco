import React from 'react';
import { Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../../types';
import type { ComponentModule } from '../../../modules/registry';
import type { EventHandler } from '../../../events/types';
import { PropSection } from '../../props/PropSection';
import { EventEditor } from '../EventEditor';
import { boundEventCount } from './summaries';

/** The widget's event handlers, collapsed at the end; the header counts the bound events. */
export const EventsSection: React.FC<{
  component: ContainerComponent;
  module: ComponentModule;
  onUpdateEvents: (events: Record<string, EventHandler[]>) => void;
}> = ({ component, module, onUpdateEvents }) => {
  const { t } = useTranslation();
  const count = boundEventCount(component);
  const summary = count === 0
    ? t('properties.panel.eventsNone', { defaultValue: 'None' })
    : t('properties.panel.eventsBound', { defaultValue: '{{count}} bound', count });
  return (
    <PropSection id="frame.events" icon={<Zap />} title={t('editor.events', { defaultValue: 'Events' })} summary={summary}>
      <div data-props-legacy className="apb-props-legacy">
        <EventEditor component={component} module={module} onUpdateEvents={onUpdateEvents} hideTitle />
      </div>
    </PropSection>
  );
};

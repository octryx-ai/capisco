import React from 'react';
import { useTranslation } from 'react-i18next';
import { displayText } from '../../../components/props';
import type { ComponentPropertiesProps } from '../../registry';
import { AppearanceSection } from './appearance/AppearanceSection';
import { ContentSection } from './content/ContentSection';
import { PageActionSection } from './action/PageActionSection';
import { ServerActionSection } from './action/ServerActionSection';
import { SubActionsSection } from './action/SubActionsSection';
import { WorkflowSection } from './action/WorkflowSection';
import { useButtonConfig } from './useButtonConfig';
import { useWorkflowOptions } from './useWorkflowOptions';

/**
 * Button settings, one section per concern: content, appearance, then the
 * actions a click can trigger (page, server action, workflow, dropdown).
 */
export const ButtonProperties: React.FC<ComponentPropertiesProps> = props => {
  const { t } = useTranslation();
  const api = useButtonConfig(props);
  const { workflows, loading, error } = useWorkflowOptions();
  return <>
    <ContentSection api={api} label={displayText(props.component.content, t as any)} />
    <AppearanceSection api={api} />
    <PageActionSection api={api} />
    <ServerActionSection api={api} />
    <WorkflowSection api={api} workflows={workflows} loading={loading} error={error} />
    <SubActionsSection api={api} workflows={workflows} />
  </>;
};

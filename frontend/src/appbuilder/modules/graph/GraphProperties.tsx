import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Boxes, Gauge, Image, MessageSquare, MousePointerClick, Palette, Share2, SlidersHorizontal, Sparkles, Spline } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, SpecSection } from '../../components/props';
import { arrowSummary } from '../../components/props/fields/specs/analyticsA';
import { loadIconLibrary, useIconLibraryVersion } from '../../icons/iconLibrary';
import { graphStyleName } from './graphPresets';
import { toolbarMode } from './GraphControls';
import { graphFieldContext } from './graphFieldContext';
import { graphDataFields } from './graphDataFields';
import { graphNodeFields } from './graphNodeFields';
import { graphEdgeFields } from './graphEdgeFields';
import { graphViewerFields } from './graphViewerFields';
import { graphStyleFields } from './graphStyleFields';

/**
 * Properties of the graph widget. Two input forms: an edge list from SQL (source and target column) or an
 * AGE result in which nodes and edges sit in the columns as agtype.
 */
export const GraphProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  useIconLibraryVersion();
  useEffect(() => {
    void loadIconLibrary();
  }, []);
  const ctx = graphFieldContext(t, set, component);
  const { edges, shapes, iconsOn } = ctx;
  const { fields, display } = graphDataFields(ctx);
  const { icons, highlight } = graphNodeFields(ctx);
  const { edgeLook, tooltips } = graphEdgeFields(ctx);
  const { viewerControls, bundles, interaction } = graphViewerFields(ctx);
  const { styles, look } = graphStyleFields(ctx, { component, containerId, onUpdateComponent });
  const on = t('props.panel.on', { defaultValue: 'On' });
  const none = t('props.panel.none', { defaultValue: 'None' });
  return (
    <>
      <DataSourceSection
        id="graph.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        ownQueryOnlyWithoutPageQuery
        labels={{
          pageQuery: t('props.graph.pageQuery', { defaultValue: 'Page query' }),
          pageQueryHint: t('props.graph.pageQueryHint', {
            defaultValue: 'For Apache AGE set the page query to "cypher"; the graph name and the column list live there.'
          }),
          sql: t('props.graph.query', { defaultValue: 'Query' }),
          sqlPlaceholder: t('props.graph.queryPlaceholder', { defaultValue: 'SELECT customer_id AS source, product_id AS target, amount FROM orders' })
        }}
      />
      <SpecSection
        {...card}
        id="graph.fields"
        defaultOpen
        titleSlot
        icon={<Share2 />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={v => (edges(v) ? arrowSummary(v.sourceField, v.targetField, v.weightField) : shapes[1].label)}
      />
      <SpecSection
        {...card}
        id="graph.style"
        icon={<Palette />}
        title={t('props.graph.styleSection', { defaultValue: 'Style' })}
        items={look}
        summary={v => styles.find(st => st.value === graphStyleName(v.graphStyle))?.label || ''}
      />
      <SpecSection
        {...card}
        id="graph.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        summaryKeys={['edgeMode', 'layout', 'maxNodes']}
      />
      <SpecSection
        {...card}
        id="graph.icons"
        icon={<Image />}
        title={t('props.graph.iconsSection', { defaultValue: 'Icons and badges' })}
        items={icons}
        summary={v =>
          [
            iconsOn(v) ? t('props.graph.summaryIcons', { defaultValue: 'Icons' }) : '',
            v.sourceBadgeField || v.targetBadgeField ? t('props.graph.summaryBadges', { defaultValue: 'Badges' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || none
        }
      />
      <SpecSection
        {...card}
        id="graph.highlight"
        icon={<Sparkles />}
        title={t('props.graph.highlightSection', { defaultValue: 'Highlight' })}
        items={highlight}
        summary={v =>
          [
            v.sourceHighlightField || v.targetHighlightField ? t('props.graph.summaryStatus', { defaultValue: 'Status' }) : '',
            v.focusNode ? t('props.graph.summaryFocus', { defaultValue: 'Focus node' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || none
        }
      />
      <SpecSection
        {...card}
        id="graph.edges"
        icon={<Spline />}
        title={t('props.graph.edgesSection', { defaultValue: 'Edges' })}
        items={edgeLook}
        summary={v =>
          [
            v.edgeColorField,
            v.edgeLabelFormat && v.edgeLabelFormat !== 'text' ? v.edgeLabelFormat : '',
            v.edgeCurve === 'straight' ? t('props.graph.straight', { defaultValue: 'Straight' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || none
        }
      />
      <SpecSection
        {...card}
        id="graph.tooltips"
        icon={<MessageSquare />}
        title={t('props.graph.tooltipsSection', { defaultValue: 'Tooltips' })}
        items={tooltips}
        summary={v => (v.nodeTooltipFields || v.edgeTooltipFields || v.nodeDetailFields || v.nodeActions ? on : none)}
      />
      <SpecSection
        {...card}
        id="graph.viewer"
        icon={<Gauge />}
        title={t('props.graph.viewerSection', { defaultValue: 'Viewer controls' })}
        items={viewerControls}
        summary={v =>
          [
            (
              {
                full: t('props.graph.toolbarFull', { defaultValue: 'Full' }),
                basic: t('props.graph.toolbarBasic', { defaultValue: 'Basic' }),
                off: t('props.graph.toolbarOff', { defaultValue: 'None' })
              } as Record<string, string>
            )[toolbarMode(v.toolbar, v.controlPanel)],
            v.dateFromParam && v.dateToParam ? t('props.graph.summaryRange', { defaultValue: 'Date range' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || none
        }
      />
      <SpecSection
        {...card}
        id="graph.bundles"
        icon={<Boxes />}
        title={t('props.graph.bundlesSection', { defaultValue: 'Bundles' })}
        items={bundles}
        summary={v => String(v.bundleTypes || '').trim() || none}
      />
      <SpecSection
        {...card}
        id="graph.interaction"
        icon={<MousePointerClick />}
        title={t('props.panel.interactionSection', { defaultValue: 'Interaction' })}
        items={interaction}
        summary={v =>
          [
            v.selectionName,
            v.selectionParam,
            (v.legendFilter === undefined || v.legendFilter === '' ? String(v.legendToggle ?? 'true') !== 'false' : String(v.legendFilter) === 'true')
              ? t('props.graph.summaryLegendToggle', { defaultValue: 'Legend filters' })
              : '',
            v.expandQuery ? t('props.graph.summaryExpand', { defaultValue: 'Expand' }) : ''
          ]
            .filter(Boolean)
            .join(' · ') || none
        }
      />
    </>
  );
};

export default GraphProperties;

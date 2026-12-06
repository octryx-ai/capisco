import type { GraphStyleName } from './graphPresets';
import type { MappingItemDto } from '../../services/MappingListService';
import type { TFunc } from '../../../utils/translateFunction';
import { graphGroupReference } from './graphGroups';
import { useCallback, useMemo, useRef } from 'react';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { EdgeListConfig, GraphData, buildGraphFromAgtype, buildGraphFromEdgeList } from './graphModel';
import { focusIds } from './graphVisuals';
import { parseStyleThresholds, styleForCount } from './graphPresets';
import { bundleGraph, parseBundleTypes } from './graphBundles';
import { SAMPLE_ROWS } from './graphSampleRows';

interface UseGraphModelOptions {
  props: Record<string, any>;
  format: string;
  maxNodes: number;
  sourceField: string;
  targetField: string;
  paramTick: number;
  groupReferences: MappingItemDto[];
  t: TFunc;
  namedRows: any[];
  rows: any[];
  editMode: boolean;
  configuredStyle: GraphStyleName;
}

export function useGraphModel({
  props,
  format,
  maxNodes,
  sourceField,
  targetField,
  paramTick,
  groupReferences,
  t,
  namedRows,
  rows,
  editMode,
  configuredStyle,
}: UseGraphModelOptions) {
  const nodeAttributes = useMemo(() => {
    const out: NonNullable<EdgeListConfig['nodeAttributes']> = {};
    const pair = (name: string, source?: string, target?: string) => {
      if (source || target) out[name] = { source: source || undefined, target: target || undefined };
    };
    pair('icon', props.sourceIconField, props.targetIconField);
    pair('badge', props.sourceBadgeField, props.targetBadgeField);
    pair('highlight', props.sourceHighlightField, props.targetHighlightField);
    // what the tooltip and the node card call the node (a masked value, a name) - the caption stays the label
    pair('title', props.sourceTitleField, props.targetTitleField);
    // a numeric value per node that sets its diameter instead of the degree (graphNodeSizing)
    pair('size', props.sizeField, props.targetSizeField || props.sizeField);
    return out;
  }, [props.sourceIconField, props.targetIconField, props.sourceBadgeField, props.targetBadgeField, props.sourceHighlightField, props.targetHighlightField,
      props.sourceTitleField, props.targetTitleField, props.sizeField, props.targetSizeField]);

  const buildGraph = useCallback((source: any[], sample: boolean): GraphData => {
    if (format === 'agtype' && !sample) return buildGraphFromAgtype(source, maxNodes, nodeAttributes);
    return buildGraphFromEdgeList(source, {
      sourceField: sample ? 'source' : sourceField,
      targetField: sample ? 'target' : targetField,
      sourceLabelField: props.sourceLabelField,
      targetLabelField: props.targetLabelField,
      sourceGroupField: sample ? 'source_type' : props.sourceGroupField,
      targetGroupField: sample ? 'target_type' : props.targetGroupField,
      edgeLabelField: props.edgeLabelField,
      edgeStyleField: props.edgeStyleField,
      weightField: sample ? 'amount' : props.weightField,
      edgeMode: props.edgeMode === 'evidence' ? 'evidence' : 'aggregate',
      maxNodes,
      nodeAttributes,
      edgeColorField: props.edgeColorField || undefined,
      edgeCurrencyField: props.edgeCurrencyField || undefined
    });
  }, [format, sourceField, targetField, maxNodes, nodeAttributes, props.sourceLabelField, props.targetLabelField, props.sourceGroupField,
      props.targetGroupField, props.edgeLabelField, props.edgeStyleField, props.weightField, props.edgeMode, props.edgeColorField, props.edgeCurrencyField]);

  // ------------------------------------------------------------------ Style for the size, bundles, viewer state

  const focus = useMemo(
    () => (props.focusNode ? focusIds(resolveAll(String(props.focusNode), (window as any).capiscoSelectedRow || null)) : new Set<string>()),
    // paramTick: the focus may name a page parameter or the selected row
    [props.focusNode, paramTick]
  );
  // The focus as text: a new Set per page-parameter change must not rebuild the drawing
  const focusKey = useMemo(() => [...focus].sort().join('\u0001'), [focus]);
  const typeLabel = useCallback((group?: string) => {
    if (!group) return '';
    const reference = graphGroupReference(group, groupReferences);
    return reference.controlled ? resolveI18n(reference.label, t) : group;
  }, [groupReferences, t]);
  // bundleTypes: look-alike leaves of these types hanging on the same neighbours become one "+N" node
  const bundleTypes = useMemo(() => parseBundleTypes(props.bundleTypes), [props.bundleTypes]);
  const bundleConfig = useMemo(() => ({
    types: bundleTypes, min: parseInt(String(props.bundleMin || ''), 10) || undefined, keep: new Set(focusKey ? focusKey.split('\u0001') : [])
  }), [bundleTypes, props.bundleMin, focusKey]);

  const rawGraph: GraphData = useMemo(() => {
    const currentRows = props.queryName ? namedRows : rows;
    const useSample = editMode && currentRows.length === 0;
    return buildGraph(useSample ? SAMPLE_ROWS : currentRows, useSample);
  }, [rows, namedRows, props.queryName, editMode, buildGraph]);
  // styleByNodeCount ({"card": 25}): a style for small pictures gives way above that many (drawn) nodes
  const styleThresholds = useMemo(() => parseStyleThresholds(props.styleByNodeCount), [props.styleByNodeCount]);
  const drawnCount = useMemo(() => (bundleTypes.length ? bundleGraph(rawGraph, bundleConfig).graph.nodes.length : rawGraph.nodes.length),
    [rawGraph, bundleConfig, bundleTypes.length]);
  const preset = styleForCount(configuredStyle, drawnCount, styleThresholds, props.styleFallback);
  const presetRef = useRef(preset);
  presetRef.current = preset;
  // A card graph is meant to be read around the focus entity: radial unless the page chose a layout
  const layoutName = (props.layout as string) || (preset === 'card' ? 'radial' : 'cose');

  return {
    layoutName,
    preset,
    presetRef,
    rawGraph,
    bundleTypes,
    bundleConfig,
    typeLabel,
    focus,
    buildGraph,
  };
}

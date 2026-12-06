import { FieldItem } from '../../components/props';
import type { GraphFieldContext } from './graphFieldContext';

/** The data mapping and display fields of the graph widget. */
export function graphDataFields(ctx: GraphFieldContext) {
  const { t, edges, shapes } = ctx;
  const fields: FieldItem[] = [
    { kind: 'select', key: 'format', label: t('props.graph.shape', { defaultValue: 'Data shape' }), options: shapes, fallback: 'edges' },
    {
      kind: 'row',
      when: edges,
      items: [
        { key: 'sourceField', label: t('props.graph.sourceColumn', { defaultValue: 'Source column' }), placeholder: 'customer_id' },
        { key: 'targetField', label: t('props.graph.targetColumn', { defaultValue: 'Target column' }), placeholder: 'product_id' }
      ]
    },
    {
      kind: 'row',
      when: edges,
      items: [
        {
          key: 'sourceGroupField',
          label: t('props.graph.sourceType', { defaultValue: 'Type of the source (colouring)' }),
          placeholder: t('props.graph.sourceTypePlaceholder', { defaultValue: 'e.g. source_type' })
        },
        {
          key: 'targetGroupField',
          label: t('props.graph.targetType', { defaultValue: 'Type of the target' }),
          placeholder: t('props.graph.targetTypePlaceholder', { defaultValue: 'e.g. target_type' })
        }
      ]
    },
    {
      kind: 'row',
      when: edges,
      items: [
        { key: 'sourceLabelField', label: t('props.graph.sourceLabel', { defaultValue: 'Caption of the source' }) },
        { key: 'targetLabelField', label: t('props.graph.targetLabel', { defaultValue: 'Caption of the target' }) }
      ]
    },
    {
      kind: 'row',
      when: edges,
      items: [
        {
          key: 'edgeLabelField',
          label: t('props.graph.edgeLabel', { defaultValue: 'Edge caption' }),
          placeholder: t('props.graph.edgeLabelPlaceholder', { defaultValue: 'e.g. relation' })
        },
        {
          key: 'weightField',
          label: t('props.graph.weight', { defaultValue: 'Weight (edge thickness)' }),
          placeholder: t('props.common.egAmount', { defaultValue: 'e.g. amount' })
        }
      ]
    },
    {
      key: 'edgeStyleField',
      when: edges,
      label: t('props.graph.edgeStyle', { defaultValue: 'Edge line style column (optional)' }),
      placeholder: t('props.graph.edgeStylePlaceholder', { defaultValue: 'e.g. line_style' }),
      hint: t('props.graph.edgeStyleHint', {
        defaultValue: "Values per row: 'solid', 'dashed' or 'dotted' (anything else is solid), e.g. dashed for a planned connection, solid for an active one."
      })
    }
  ];
  const display: FieldItem[] = [
    {
      kind: 'select',
      key: 'edgeMode',
      label: t('props.graph.edgeMode', { defaultValue: 'Relationships' }),
      fallback: 'aggregate',
      hint: t('props.graph.weightHint', {
        defaultValue: 'Aggregate mode combines matching node pairs and adds their weights. Row mode retains each delivered row.'
      }),
      options: [
        { value: 'aggregate', label: t('props.graph.aggregate', { defaultValue: 'Combine matching pairs' }) },
        { value: 'evidence', label: t('props.graph.evidence', { defaultValue: 'Keep each row as its own edge' }) }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'layout',
          label: t('props.graph.layout', { defaultValue: 'Layout' }),
          fallback: 'cose',
          options: [
            { value: 'cose', label: t('props.graph.layoutCose', { defaultValue: 'Force based (cose)' }) },
            { value: 'radial', label: t('props.graph.layoutRadial', { defaultValue: 'Radial (focus node in the middle)' }) },
            { value: 'concentric', label: t('props.graph.layoutConcentric', { defaultValue: 'Concentric (by connections)' }) },
            { value: 'breadthfirst', label: t('props.graph.layoutBreadthfirst', { defaultValue: 'Levels (breadthfirst)' }) },
            { value: 'circle', label: t('props.graph.layoutCircle', { defaultValue: 'Circle' }) },
            { value: 'grid', label: t('props.chart.grid', { defaultValue: 'Grid' }) }
          ]
        },
        { kind: 'number', key: 'maxNodes', label: t('props.graph.maxNodes', { defaultValue: 'Maximum nodes' }), placeholder: '300' }
      ]
    },
    {
      kind: 'row',
      items: [
        { kind: 'toggle', key: 'showNodeLabels', defaultOn: true, label: t('props.graph.showNodeLabels', { defaultValue: 'Node captions' }) },
        {
          kind: 'number',
          key: 'nodeScale',
          min: 0.5,
          max: 2.5,
          step: 0.1,
          label: t('props.graph.nodeScale', { defaultValue: 'Node size factor' }),
          placeholder: '1'
        }
      ]
    },
    {
      kind: 'row',
      items: [
        {
          key: 'sizeField',
          label: t('props.graph.sizeField', { defaultValue: 'Node size by value (column)' }),
          placeholder: t('props.graph.sizeFieldPlaceholder', { defaultValue: 'e.g. revenue' })
        },
        {
          key: 'targetSizeField',
          label: t('props.graph.targetSizeField', { defaultValue: 'Size column for target nodes' }),
          placeholder: t('props.graph.sizeFieldPlaceholder', { defaultValue: 'e.g. revenue' })
        },
        {
          kind: 'select',
          key: 'sizeScale',
          label: t('props.graph.sizeScale', { defaultValue: 'Size scale' }),
          fallback: 'sqrt',
          options: [
            { value: 'sqrt', label: t('props.graph.sizeScaleSqrt', { defaultValue: 'Area (square root)' }) },
            { value: 'linear', label: t('props.graph.sizeScaleLinear', { defaultValue: 'Linear' }) },
            { value: 'log', label: t('props.graph.sizeScaleLog', { defaultValue: 'Logarithmic' }) }
          ]
        }
      ]
    },
    {
      kind: 'row',
      items: [
        { kind: 'number', key: 'captionSize', min: 8, max: 24, label: t('props.graph.captionSize', { defaultValue: 'Caption size (px)' }), placeholder: '11' },
        {
          kind: 'number',
          key: 'captionMaxWidth',
          min: 40,
          max: 400,
          label: t('props.graph.captionMaxWidth', { defaultValue: 'Caption width (px)' }),
          placeholder: '110'
        }
      ]
    },
    {
      kind: 'number',
      key: 'groupReferenceListId',
      min: 1,
      label: t('props.graph.groupReference', { defaultValue: 'Reference list for type labels and colours (optional)' })
    },
    {
      kind: 'note',
      text: t('props.graph.maxNodesHint', {
        defaultValue:
          'At the node limit, the graph and its table show the same bounded subset. A separate selection context allows inspection without replacing the page selection.'
      })
    }
  ];

  return { fields, display };
}

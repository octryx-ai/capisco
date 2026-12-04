import { FieldItem, JsonListEditor, KeyValueEditor } from '../../components/props';
import { MappingListPicker } from '../../components/common/MappingListPicker';
import type { GraphFieldContext } from './graphFieldContext';

/** The edge look and tooltip/node card fields of the graph widget. */
export function graphEdgeFields(ctx: GraphFieldContext) {
  const { t, set, formats, tipColumns } = ctx;
  const edgeLook: FieldItem[] = [
    {
      key: 'edgeColorField',
      label: t('props.graph.edgeColorField', { defaultValue: 'Edge colour column' }),
      placeholder: t('props.graph.edgeColorFieldPlaceholder', { defaultValue: 'e.g. outcome' })
    },
    {
      kind: 'custom',
      when: v => !!v.edgeColorField,
      render: v => (
        <KeyValueEditor
          label={t('props.graph.edgeColors', { defaultValue: 'Colour per value' })}
          value={v.edgeColors || ''}
          onChange={json => set('edgeColors', json)}
          keyLabel={t('props.graph.value', { defaultValue: 'Value' })}
          keyPlaceholder="pending"
          valueLabel={t('props.graph.colour', { defaultValue: 'Colour' })}
          valuePlaceholder="#e67e22"
          hint={t('props.graph.edgeColorsHint', {
            defaultValue:
              'Write them in rising importance (open, rejected, failed): when several rows form one edge, the later entry wins. They also appear in the legend.'
          })}
        />
      )
    },
    {
      kind: 'custom',
      when: v => !!v.edgeColorField,
      render: v => (
        <MappingListPicker
          value={v.edgeColorListId || ''}
          onChange={id => set('edgeColorListId', id)}
          label={t('props.graph.edgeColorList', { defaultValue: 'Reference list for edge colours (optional)' })}
          noneText={t('props.graph.iconListNone', { defaultValue: '-- none --' })}
        />
      )
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'edgeLabelFormat',
          label: t('props.graph.edgeLabelFormat', { defaultValue: 'Caption format' }),
          fallback: 'text',
          options: formats
        },
        { key: 'edgeCurrency', label: t('props.graph.edgeCurrency', { defaultValue: 'Currency (ISO)' }), placeholder: 'EUR' }
      ]
    },
    {
      key: 'edgeCurrencyField',
      label: t('props.graph.edgeCurrencyField', { defaultValue: 'Currency column (instead of a fixed one)' }),
      placeholder: 'currency'
    },
    {
      kind: 'note',
      text: t('props.graph.edgeLabelFormatHint', { defaultValue: 'Number formats show the sum of the combined rows (three orders of 50 read 150).' })
    },
    {
      kind: 'row',
      items: [
        {
          kind: 'select',
          key: 'edgeCurve',
          label: t('props.graph.edgeCurve', { defaultValue: 'Edges' }),
          fallback: 'curved',
          options: [
            { value: 'curved', label: t('props.graph.curved', { defaultValue: 'Curved' }) },
            { value: 'straight', label: t('props.graph.straight', { defaultValue: 'Straight' }) }
          ]
        },
        { kind: 'toggle', key: 'showEdgeLabels', defaultOn: true, label: t('props.graph.showEdgeLabels', { defaultValue: 'Edge captions' }) }
      ]
    },
    { kind: 'number', key: 'maxEdges', min: 0, label: t('props.graph.maxEdges', { defaultValue: 'Maximum edges (heaviest first, empty = all)' }) }
  ];

  const tooltips: FieldItem[] = [
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.graph.nodeTooltip', { defaultValue: 'Node tooltip' })}
          value={v.nodeTooltipFields || ''}
          onChange={json => set('nodeTooltipFields', json)}
          columns={tipColumns(true)}
          rowsOpen={false}
          rowTitle={row => String(row.label || row.field || '')}
          hint={t('props.graph.nodeTooltipHint', {
            defaultValue: 'Shown when the pointer rests on a node. In an edge list a target node reads the target column when one is given.'
          })}
        />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.graph.edgeTooltip', { defaultValue: 'Edge tooltip' })}
          value={v.edgeTooltipFields || ''}
          onChange={json => set('edgeTooltipFields', json)}
          columns={tipColumns(false)}
          rowsOpen={false}
          rowTitle={row => String(row.label || row.field || '')}
        />
      )
    },
    {
      kind: 'row',
      items: [
        {
          key: 'sourceTitleField',
          label: t('props.graph.sourceTitleField', { defaultValue: 'Title of source nodes (columns)' }),
          placeholder: 'customer_name'
        },
        {
          key: 'targetTitleField',
          label: t('props.graph.targetTitleField', { defaultValue: 'Title of target nodes (columns)' }),
          placeholder: 'email, network'
        }
      ]
    },
    {
      kind: 'note',
      text: t('props.graph.titleFieldHint', {
        defaultValue:
          'Tooltip and node card call the node by this column instead of its caption; a comma list takes the first non-empty column (one per kind of node).'
      })
    },
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.graph.nodeDetail', { defaultValue: 'Node card: facts' })}
          value={v.nodeDetailFields || ''}
          onChange={json => set('nodeDetailFields', json)}
          rowsOpen={false}
          rowTitle={row => String(row.label || row.field || '')}
          columns={[...tipColumns(true), { key: 'copy', label: t('props.graph.tipCopy', { defaultValue: 'Can be copied' }), type: 'checkbox' as const }]}
          hint={t('props.graph.nodeDetailHint', {
            defaultValue: 'A click on a node opens its card with these lines (empty: the tooltip lines) and the actions below.'
          })}
        />
      )
    },
    {
      kind: 'code',
      key: 'nodeActions',
      rows: 5,
      label: t('props.graph.nodeActions', { defaultValue: 'Node card: actions (JSON)' }),
      placeholder:
        '[{"label":"Open person","icon":"user","groups":["customer"],"link":{"pageId":12,"params":{"customer":"customer_key"},"requiredParams":["customer"]}},{"action":"isolate"},{"action":"hide"}]',
      hint: t('props.graph.nodeActionsHint', {
        defaultValue:
          "One button each: a page link filled from the node's row (link with pageId, params, requiredParams, openIn), or action isolate (only its neighbourhood), hide, copy (field). groups and side limit a button to node types and source/target nodes."
      })
    }
  ];

  return { edgeLook, tooltips };
}

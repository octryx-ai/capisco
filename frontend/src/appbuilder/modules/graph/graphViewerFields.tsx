import { FieldItem, JsonListEditor, SegmentedControl as SegmentedField } from '../../components/props';
import { toolbarMode } from './GraphControls';
import type { GraphFieldContext } from './graphFieldContext';

/** The viewer control, bundling and interaction fields of the graph widget. */
export function graphViewerFields(ctx: GraphFieldContext) {
  const { t, set, fullToolbar, component } = ctx;
  const viewerControls: FieldItem[] = [
    {
      kind: 'custom',
      render: v => (
        <SegmentedField
          label={t('props.graph.toolbar', { defaultValue: 'Toolbar in the graph' })}
          value={toolbarMode(v.toolbar, v.controlPanel)}
          onChange={value => set('toolbar', value === 'full' ? 'on' : value)}
          hint={t('props.graph.toolbarHint', {
            defaultValue:
              'Full: arrangement (radial, levels, free), density, a View popover (amounts, captions, curved edges, data switches), Filter & find (strongest connections, node search) and the overview map, plus zoom, fit, hide, reload and full screen. Basic: only the latter. Viewer settings are not saved.'
          })}
          options={[
            { value: 'full', label: t('props.graph.toolbarFull', { defaultValue: 'Full' }) },
            { value: 'basic', label: t('props.graph.toolbarBasic', { defaultValue: 'Basic' }) },
            { value: 'off', label: t('props.graph.toolbarOff', { defaultValue: 'None' }) }
          ]}
        />
      )
    },
    {
      kind: 'select',
      key: 'toolbarPosition',
      when: v => toolbarMode(v.toolbar, v.controlPanel) !== 'off',
      label: t('props.graph.toolbarPosition', { defaultValue: 'Toolbar position' }),
      fallback: 'top-right',
      options: [
        { value: 'top-right', label: t('props.graph.posTopRight', { defaultValue: 'Top right' }) },
        { value: 'top-left', label: t('props.graph.posTopLeft', { defaultValue: 'Top left' }) },
        { value: 'bottom-left', label: t('props.graph.posBottomLeft', { defaultValue: 'Bottom left' }) },
        { value: 'bottom-right', label: t('props.graph.posBottomRight', { defaultValue: 'Bottom right' }) }
      ]
    },
    {
      kind: 'row',
      when: fullToolbar,
      items: [
        {
          kind: 'select',
          key: 'layoutDefault',
          label: t('props.graph.layoutDefault', { defaultValue: 'Arrangement at start' }),
          fallback: '',
          options: [
            { value: '', label: t('props.graph.layoutDefaultConfigured', { defaultValue: 'As in Display' }) },
            { value: 'radial', label: t('props.graph.layoutDefaultRadial', { defaultValue: 'Radial' }) },
            { value: 'hierarchical', label: t('props.graph.layoutDefaultLevels', { defaultValue: 'In levels' }) },
            { value: 'free', label: t('props.graph.layoutDefaultFree', { defaultValue: 'Free' }) }
          ]
        },
        {
          kind: 'select',
          key: 'densityDefault',
          label: t('props.graph.densityDefault', { defaultValue: 'Density at start' }),
          fallback: 'standard',
          options: [
            { value: 'compact', label: t('props.graph.densityCompact', { defaultValue: 'Compact' }) },
            { value: 'standard', label: t('props.graph.densityStandard', { defaultValue: 'Standard' }) },
            { value: 'wide', label: t('props.graph.densityWide', { defaultValue: 'Wide' }) }
          ]
        }
      ]
    },
    { kind: 'toggle', key: 'minimap', when: fullToolbar, label: t('props.graph.minimap', { defaultValue: 'Overview map open at start' }) },
    {
      kind: 'custom',
      when: fullToolbar,
      render: v => (
        <JsonListEditor
          label={t('props.graph.switches', { defaultValue: 'Switches (page parameters)' })}
          value={v.controlSwitches || ''}
          onChange={json => set('controlSwitches', json)}
          rowsOpen={false}
          rowTitle={row => String(row.label || row.param || '')}
          columns={[
            { key: 'param', label: t('props.graph.switchParam', { defaultValue: 'Page parameter' }), placeholder: 'scope' },
            { key: 'label', label: t('props.graph.switchLabel', { defaultValue: 'Label (t: key allowed)' }) },
            {
              key: 'options',
              label: t('props.graph.switchOptions', { defaultValue: 'Options (value=label, ...)' }),
              placeholder: 'current=Current, all=All',
              wide: true
            }
          ]}
          hint={t('props.graph.switchesViewHint', {
            defaultValue: 'Shown in the View popover. Each switch writes a page parameter that the queries read with ${param.name}, e.g. current or all orders.'
          })}
        />
      )
    },
    {
      kind: 'row',
      items: [
        { key: 'dateFromParam', label: t('props.graph.dateFromParam', { defaultValue: 'Date from (page parameter)' }), placeholder: 'from' },
        { key: 'dateToParam', label: t('props.graph.dateToParam', { defaultValue: 'Date to (page parameter)' }), placeholder: 'to' }
      ]
    },
    {
      kind: 'number',
      key: 'dateDefaultDays',
      min: 1,
      label: t('props.graph.dateDefaultDays', { defaultValue: 'Default range in days (when the page has none)' }),
      hint: t('props.graph.dateRangePickerHint', {
        defaultValue:
          'Shows one time range picker above the graph (24 h, 7, 30, 90 days or an own range). The values (YYYY-MM-DD) are page parameters: the query reads ${param.from} and ${param.to}.'
      })
    }
  ];

  const bundles: FieldItem[] = [
    {
      key: 'bundleTypes',
      label: t('props.graph.bundleTypes', { defaultValue: 'Bundle these node types' }),
      placeholder: 'other_card',
      hint: t('props.graph.bundleTypesHint', {
        defaultValue:
          'Comma-separated types. Nodes of such a type that hang on exactly the same neighbours become one node "+N <type>" with a count; a click opens it, the tooltip lists the first ones, the search finds them inside. The own entity (focus) is never bundled.'
      })
    },
    {
      kind: 'number',
      key: 'bundleMin',
      min: 2,
      label: t('props.graph.bundleMin', { defaultValue: 'Bundle from this many alike nodes' }),
      placeholder: '3',
      when: v => !!String(v.bundleTypes || '').trim()
    },
    {
      key: 'bundleLabel',
      label: t('props.graph.bundleLabel', { defaultValue: 'Bundle caption' }),
      placeholder: '+{{count}} other customers',
      when: v => !!String(v.bundleTypes || '').trim(),
      hint: t('props.graph.bundleLabelHint', {
        defaultValue:
          'Text or t:key with {{countMark}} (and {{typeMark}}), e.g. "+{{countMark}} other customers" - for a real plural. A JSON object gives one caption per type. Empty: "+N <type>".',
        countMark: '{{count}}',
        typeMark: '{{type}}'
      })
    }
  ];

  const interaction: FieldItem[] = [
    {
      key: 'selectionName',
      label: t('props.graph.selectionName', { defaultValue: 'Separate selection context (optional)' }),
      placeholder: 'relationshipSelection'
    },
    {
      kind: 'row',
      items: [
        { key: 'selectionParam', label: t('props.graph.selectionParam', { defaultValue: 'Click writes page parameter' }), placeholder: 'nodeKey' },
        { key: 'selectionParamField', label: t('props.graph.selectionParamField', { defaultValue: 'Value from' }), placeholder: 'nodeId' }
      ]
    },
    {
      kind: 'toggle',
      key: 'legendFilter',
      checked: v =>
        v === undefined || v === null || v === '' ? String(component.properties?.legendToggle ?? 'true') !== 'false' : v === true || v === 'true' || v === 'on',
      label: t('props.graph.legendFilter', { defaultValue: 'Legend chips filter: types and outcomes with counts, a click hides or shows them' })
    },
    {
      kind: 'code',
      key: 'expandQuery',
      rows: 4,
      label: t('props.graph.expandQuery', { defaultValue: 'Double-click expands with (SQL, optional)' }),
      placeholder: 'SELECT customer_id AS source, product_id AS target FROM orders WHERE customer_id = ${nodeId} OR product_id = ${nodeId}',
      hint: t('props.graph.expandQueryHint', {
        defaultValue:
          "Runs on the tile's dataset with ${nodeId}, ${nodeLabel}, ${nodeGroup} and the node's row fields; returns rows in the same shape as the graph query. New nodes are added around the clicked one."
      })
    },
    {
      kind: 'number',
      key: 'expandMaxNodes',
      min: 2,
      label: t('props.graph.expandMaxNodes', { defaultValue: 'Node limit when expanding' }),
      placeholder: '500'
    },
    {
      kind: 'note',
      when: v => !!v.expandQuery && !component.dataset,
      tone: 'warn',
      text: t('props.graph.expandNeedsDataset', { defaultValue: 'Expanding needs a dataset on this tile (Data card), also when the graph reads a page query.' })
    }
  ];

  return { viewerControls, bundles, interaction };
}

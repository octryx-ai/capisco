import { FieldItem, KeyValueEditor } from '../../components/props';
import { MappingListPicker } from '../../components/common/MappingListPicker';
import type { GraphFieldContext } from './graphFieldContext';

/** The node icon and status highlight fields of the graph widget. */
export function graphNodeFields(ctx: GraphFieldContext) {
  const { t, set, iconKeys, iconsValueOn, iconsOn, sidePair, component } = ctx;
  const icons: FieldItem[] = [
    {
      kind: 'toggle',
      key: 'nodeIcons',
      checked: v => iconsValueOn(v, component.properties?.graphStyle),
      label: t('props.graph.nodeIcons', { defaultValue: 'Draw nodes as icons' }),
      hint: t('props.graph.nodeIconsHint', {
        defaultValue:
          'Icons come from the icon library (Reference lists -> Icon library): built-in pictures and the ones administrators uploaded. A node takes the icon of its icon value, else of its type, else the default icon; without any it stays a coloured circle.'
      })
    },
    {
      ...sidePair(
        'sourceIconField',
        'targetIconField',
        t('props.graph.iconValue', { defaultValue: 'Icon value' }),
        t('props.graph.iconValuePlaceholder', { defaultValue: 'e.g. category' })
      ),
      when: iconsOn
    },
    {
      kind: 'custom',
      when: iconsOn,
      render: v => (
        <KeyValueEditor
          label={t('props.graph.iconMapping', { defaultValue: 'Icon per value' })}
          value={v.iconMapping || ''}
          onChange={json => set('iconMapping', json)}
          keyLabel={t('props.graph.value', { defaultValue: 'Value' })}
          keyPlaceholder="5411"
          valueLabel={t('props.graph.iconKey', { defaultValue: 'Icon key' })}
          valuePlaceholder="location"
          valueSuggestions={iconKeys}
          hint={t('props.graph.iconMappingHint', { defaultValue: 'Value of the icon column -> icon key. A value that is itself an icon key needs no entry.' })}
        />
      )
    },
    {
      kind: 'custom',
      when: iconsOn,
      render: v => (
        <MappingListPicker
          value={v.iconListId || ''}
          onChange={id => set('iconListId', id)}
          label={t('props.graph.iconList', { defaultValue: 'Reference list for icons (optional)' })}
          noneText={t('props.graph.iconListNone', { defaultValue: '-- none --' })}
          hint={t('props.graph.iconListHint', {
            defaultValue: "Each entry's icon (and icon colour) is used for nodes whose icon value matches the entry, e.g. a list of product category groups."
          })}
        />
      )
    },
    {
      kind: 'custom',
      when: iconsOn,
      render: v => (
        <KeyValueEditor
          label={t('props.graph.typeIcons', { defaultValue: 'Icon per node type (fallback)' })}
          value={v.typeIcons || ''}
          onChange={json => set('typeIcons', json)}
          keyLabel={t('props.graph.nodeType', { defaultValue: 'Node type' })}
          keyPlaceholder="card"
          valueLabel={t('props.graph.iconKey', { defaultValue: 'Icon key' })}
          valuePlaceholder="card"
          valueSuggestions={iconKeys}
          hint={t('props.graph.typeIconsHint', {
            defaultValue:
              "Used when the icon value has no picture. Types named like a library icon (customer, product, person, location ...) find it on their own; the type reference list's icons count too."
          })}
        />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <KeyValueEditor
          label={t('props.graph.nodeColors', { defaultValue: 'Colour per node type' })}
          value={v.nodeColors || ''}
          onChange={json => set('nodeColors', json)}
          keyLabel={t('props.graph.nodeType', { defaultValue: 'Node type' })}
          keyPlaceholder="card"
          valueLabel={t('props.graph.colour', { defaultValue: 'Colour' })}
          valuePlaceholder="#2f736d"
          hint={t('props.graph.nodeColorsHint', {
            defaultValue:
              'Wins over the type reference list. An edge colour value with the same name takes the same colour unless the edge colours name it themselves.'
          })}
        />
      )
    },
    {
      key: 'defaultIcon',
      when: iconsOn,
      list: 'apb-graph-icon-keys',
      label: t('props.graph.defaultIcon', { defaultValue: 'Default icon' }),
      placeholder: 'unknown'
    },
    {
      kind: 'select',
      key: 'badgeKind',
      label: t('props.graph.badgeKind', { defaultValue: 'Corner badge' }),
      fallback: 'flag',
      options: [
        { value: 'flag', label: t('props.graph.badgeFlag', { defaultValue: 'Country flag (ISO code)' }) },
        { value: 'text', label: t('props.graph.badgeText', { defaultValue: 'Short text' }) },
        { value: 'icon', label: t('props.graph.badgeIcon', { defaultValue: 'Icon key' }) }
      ]
    },
    sidePair(
      'sourceBadgeField',
      'targetBadgeField',
      t('props.graph.badgeValue', { defaultValue: 'Badge value' }),
      t('props.graph.badgeValuePlaceholder', { defaultValue: 'e.g. country' })
    ),
    {
      kind: 'custom',
      render: () => (
        <datalist id="apb-graph-icon-keys">
          {iconKeys.map(k => (
            <option key={k} value={k} />
          ))}
        </datalist>
      )
    }
  ];

  const highlight: FieldItem[] = [
    sidePair(
      'sourceHighlightField',
      'targetHighlightField',
      t('props.graph.highlightValue', { defaultValue: 'Highlight value' }),
      t('props.graph.highlightPlaceholder', { defaultValue: 'e.g. status_flag' })
    ),
    {
      kind: 'custom',
      render: v => (
        <KeyValueEditor
          label={t('props.graph.statusColors', { defaultValue: 'Status colour per value' })}
          value={v.highlightColors || ''}
          onChange={json => set('highlightColors', json)}
          keyLabel={t('props.graph.value', { defaultValue: 'Value' })}
          keyPlaceholder="rejected"
          valueLabel={t('props.graph.colour', { defaultValue: 'Colour' })}
          valuePlaceholder="#c02f2f"
          hint={t('props.graph.statusColorsHint', {
            defaultValue:
              'Without entries every true-ish value (1, true, yes, any text but 0/false/no) is marked. The words choose the shape of the mark, so it never depends on colour alone: failed/error a disc with "!", warning/pending a triangle, valid/completed a tick.'
          })}
        />
      )
    },
    { kind: 'color', key: 'highlightColor', resettable: true, label: t('props.graph.statusColor', { defaultValue: 'Default status colour' }) },
    {
      kind: 'row',
      items: [
        {
          key: 'focusNode',
          label: t('props.graph.focusNode', { defaultValue: 'Focus node (ring)' }),
          placeholder: '${param.node_id}',
          hint: t('props.graph.focusNodeHint', {
            defaultValue:
              'Node id(s) to mark with a ring, e.g. the customer of the page: ${param.x}, ${field} of the selected row; several separated by commas.'
          })
        },
        { kind: 'color', key: 'focusColor', resettable: true, label: t('props.graph.focusColor', { defaultValue: 'Ring colour' }) }
      ]
    }
  ];

  return { icons, highlight };
}

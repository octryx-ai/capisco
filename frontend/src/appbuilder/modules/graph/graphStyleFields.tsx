import React from 'react';
import { FieldItem, KeyValueEditor } from '../../components/props';
import { GraphStyleName, graphStyleName } from './graphPresets';
import type { GraphFieldContext } from './graphFieldContext';
import type { ComponentPropertiesProps } from '../registry';

/** A small drawing of each style for the picker: two nodes and an edge, as the style draws them. */
const StylePreview: React.FC<{ style: GraphStyleName }> = ({ style }) => {
  const ring = '#3d6a9e';
  const ink = '#4a5058';
  const line = '#b4b9c3';
  const accent = '#2f5ba8';
  const glyph = (x: number, y: number, c: string) => (
    <path d={`M${x - 5} ${y - 3}h10v6h-10z M${x - 5} ${y - 1}h10`} fill="none" stroke={c} strokeWidth={1.2} strokeLinejoin="round" />
  );
  if (style === 'card')
    return (
      <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
        <line x1="34" y1="20" x2="62" y2="20" stroke={line} strokeWidth={2} />
        {[
          [4, accent],
          [62, '#d5d9e0']
        ].map(([x, b], i) => (
          <g key={i}>
            <rect x={Number(x)} y="10" width="30" height="20" rx="4" fill="#fff" stroke={String(b)} strokeWidth={i === 0 ? 1.5 : 1} />
            <rect x={Number(x) + 3} y="14" width="8" height="8" rx="2" fill={ring} fillOpacity={0.14} />
            <rect x={Number(x) + 13} y="15" width="13" height="2.5" rx="1.2" fill={ink} />
            <rect x={Number(x) + 13} y="20" width="9" height="2" rx="1" fill="#9aa1ad" />
          </g>
        ))}
      </svg>
    );
  const solid = style === 'solid';
  const classic = style === 'classic';
  return (
    <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
      <line x1="30" y1="20" x2="66" y2="20" stroke={classic ? '#2a78d6' : line} strokeWidth={classic ? 2.5 : 1.5} />
      {!classic && <path d="M66 20l-6-3v6z" fill="#c02f2f" />}
      {[
        [20, '#2a78d6'],
        [76, '#1baf7a']
      ].map(([x, c], i) => (
        <g key={i}>
          {classic ? (
            <circle cx={Number(x)} cy="20" r="10" fill={String(c)} stroke="#fff" strokeWidth={2} />
          ) : solid ? (
            <circle cx={Number(x)} cy="20" r="10" fill={i === 0 ? '#3d5f8f' : '#3a7a63'} stroke="#fff" strokeWidth={2} />
          ) : (
            <circle cx={Number(x)} cy="20" r="10" fill="#fff" stroke={i === 0 ? accent : '#3a7a63'} strokeWidth={i === 0 ? 2.2 : 1.3} />
          )}
          {!classic && glyph(Number(x), 20, solid ? '#fff' : i === 0 ? '#3d5f8f' : '#3a7a63')}
        </g>
      ))}
      {!classic && <circle cx="84" cy="12" r="3.4" fill="#a2670f" stroke="#fff" strokeWidth={1.2} />}
    </svg>
  );
};

/** The style picker of the graph widget; choosing cards also switches a default layout to radial. */
export function graphStyleFields(
  ctx: GraphFieldContext,
  { component, containerId, onUpdateComponent }: Pick<ComponentPropertiesProps, 'component' | 'containerId' | 'onUpdateComponent'>
) {
  const { t, set } = ctx;
  const styles: { value: GraphStyleName; label: string; hint: string }[] = [
    {
      value: 'outline',
      label: t('props.graph.styleOutline', { defaultValue: 'Outline' }),
      hint: t('props.graph.styleOutlineHint', { defaultValue: 'Light discs, ring in the type colour, line icon' })
    },
    {
      value: 'solid',
      label: t('props.graph.styleSolid', { defaultValue: 'Solid' }),
      hint: t('props.graph.styleSolidHint', { defaultValue: 'Filled discs in muted colours, white line icon' })
    },
    {
      value: 'card',
      label: t('props.graph.styleCard', { defaultValue: 'Cards' }),
      hint: t('props.graph.styleCardHint', { defaultValue: 'Name and category on compact cards, radial around the focus node' })
    },
    {
      value: 'classic',
      label: t('props.graph.styleClassic', { defaultValue: 'Classic' }),
      hint: t('props.graph.styleClassicHint', { defaultValue: 'Coloured circles, as before' })
    }
  ];
  const chooseStyle = (value: GraphStyleName) => {
    const p = component.properties || {};
    // Cards are read around the focus entity: radial, unless the page already chose something other than the default
    const layout = value === 'card' && (!p.layout || p.layout === 'cose') ? { layout: 'radial' } : {};
    onUpdateComponent(component.id, containerId, { properties: { ...p, graphStyle: value, ...layout } });
  };
  const look: FieldItem[] = [
    {
      kind: 'custom',
      render: v => {
        const current = graphStyleName(v.graphStyle);
        return (
          <div
            role="radiogroup"
            aria-label={t('props.graph.graphStyle', { defaultValue: 'Graph style' })}
            data-graph-style-picker=""
            style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}
          >
            {styles.map(st => (
              <button
                key={st.value}
                type="button"
                role="radio"
                aria-checked={current === st.value}
                data-graph-style={st.value}
                onClick={() => chooseStyle(st.value)}
                style={{
                  textAlign: 'left',
                  padding: 8,
                  borderRadius: 'var(--apb-radius-sm)',
                  cursor: 'pointer',
                  background: 'var(--apb-surface, #fff)',
                  border: current === st.value ? '1.5px solid var(--apb-primary, #2f5ba8)' : '1px solid var(--apb-border, #e8e9ec)',
                  boxShadow: current === st.value ? '0 0 0 2px color-mix(in srgb, var(--apb-primary, #2f5ba8) 14%, transparent)' : 'none'
                }}
              >
                <StylePreview style={st.value} />
                <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--apb-heading, #16181d)', marginTop: 4 }}>{st.label}</span>
                <span style={{ display: 'block', fontSize: 11, lineHeight: 1.35, color: 'var(--apb-muted, #656c7a)' }}>{st.hint}</span>
              </button>
            ))}
          </div>
        );
      }
    },
    {
      kind: 'note',
      text: t('props.graph.styleHint', {
        defaultValue:
          'A style changes the drawing only: icons, badges, status, edges and tooltips work the same in each. Outline, solid and cards draw a line icon per node type, mark a status with a ring plus a shape, show the country as a round flag and dim everything outside the selected neighbourhood.'
      })
    },
    {
      kind: 'custom',
      render: v => (
        <KeyValueEditor
          label={t('props.graph.styleByNodeCount', { defaultValue: 'Style up to this many nodes' })}
          value={typeof v.styleByNodeCount === 'string' ? v.styleByNodeCount : v.styleByNodeCount ? JSON.stringify(v.styleByNodeCount) : ''}
          onChange={json => set('styleByNodeCount', json)}
          keyLabel={t('props.graph.styleKey', { defaultValue: 'Style' })}
          keyPlaceholder="card"
          valueLabel={t('props.graph.styleMaxNodes', { defaultValue: 'Nodes at most' })}
          valuePlaceholder="25"
          valueSuggestions={['25', '40', '80']}
          hint={t('props.graph.styleByNodeCountHint', {
            defaultValue:
              'Above the number (nodes as drawn, bundles counted once) the graph switches to the fallback style, e.g. cards up to 25 nodes, outline beyond.'
          })}
        />
      )
    },
    {
      kind: 'select',
      key: 'styleFallback',
      when: v => !!v.styleByNodeCount,
      label: t('props.graph.styleFallback', { defaultValue: 'Fallback style' }),
      fallback: 'outline',
      options: [
        { value: 'outline', label: t('props.graph.styleOutline', { defaultValue: 'Outline' }) },
        { value: 'solid', label: t('props.graph.styleSolid', { defaultValue: 'Solid' }) },
        { value: 'classic', label: t('props.graph.styleClassic', { defaultValue: 'Classic' }) }
      ]
    },
    {
      kind: 'select',
      key: 'iconSet',
      label: t('props.graph.iconSet', { defaultValue: 'Built-in icons' }),
      fallback: 'line',
      options: [
        { value: 'line', label: t('props.graph.iconSetLine', { defaultValue: 'Line icons (default)' }) },
        { value: 'illustrated', label: t('props.graph.iconSetIllustrated', { defaultValue: 'Illustrated pictures' }) }
      ],
      hint: t('props.graph.iconSetHint', { defaultValue: 'Icons uploaded in the icon library replace a key in either set.' })
    },
    {
      kind: 'select',
      key: 'highlightEffect',
      when: v => graphStyleName(v.graphStyle) === 'classic',
      label: t('props.graph.highlightEffect', { defaultValue: 'Status highlight (classic style)' }),
      fallback: 'ring',
      options: [
        { value: 'ring', label: t('props.graph.highlightRing', { defaultValue: 'Ring in the status colour' }) },
        { value: 'glow', label: t('props.graph.highlightGlow', { defaultValue: 'Glow (earlier look)' }) }
      ]
    }
  ];

  return { styles, look };
}

import React from 'react';
import { TimelineStyleName } from './styleModel';

/** Small pictures of the four drawings for the Style card of the properties panel. */
export const TimelineStylePreview: React.FC<{ style: TimelineStyleName }> = ({ style }) => {
  const line = '#b4b9c3';
  const good = '#1c7a52';
  const warn = '#a2670f';
  const crit = '#c02f2f';
  const ink = '#4a5058';
  if (style === 'lanes')
    return (
      <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
        {[8, 18, 28].map(y => (
          <line key={y} x1="4" x2="92" y1={y + 5} y2={y + 5} stroke="#e8e9ec" />
        ))}
        <circle cx="30" cy="9" r="2.6" fill="#fff" stroke={good} strokeWidth="1.2" />
        <circle cx="52" cy="9" r="3.4" fill="#fff" stroke={good} strokeWidth="1.2" />
        <circle cx="70" cy="9" r="2.2" fill="#fff" stroke={good} strokeWidth="1.2" />
        <path d="M44 16.5l3 5h-6z" fill={warn} />
        <circle cx="78" cy="29" r="4.2" fill={crit} />
        <circle cx="84" cy="29" r="3" fill={crit} />
        {[20, 30, 44, 52, 70, 78, 80, 84].map((x, i) => (
          <rect key={i} x={x} y={36 - (i > 5 ? 4 : 1.6)} width="2" height={i > 5 ? 4 : 1.6} fill={i > 5 ? crit : line} />
        ))}
      </svg>
    );
  if (style === 'track')
    return (
      <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
        <line x1="4" x2="92" y1="22" y2="22" stroke={line} strokeWidth="1.2" />
        {[
          [22, good, 'a'],
          [50, warn, 'b'],
          [76, crit, 'a']
        ].map(([x, c, side]) => (
          <g key={String(x)}>
            <line x1={Number(x)} x2={Number(x)} y1={side === 'a' ? 10 : 34} y2={22} stroke={line} />
            <rect x={Number(x) - 9} y={side === 'a' ? 4 : 31} width="18" height="7" rx="3.5" fill="#fff" stroke="#d5d9e0" />
            <circle cx={Number(x)} cy="22" r="5" fill="#fff" stroke={String(c)} strokeWidth="1.3" />
            <rect x={Number(x) - 2.2} y="20.4" width="4.4" height="3.2" rx=".6" fill="none" stroke={ink} strokeWidth=".8" />
          </g>
        ))}
      </svg>
    );
  if (style === 'card')
    return (
      <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
        <line x1="4" x2="92" y1="24" y2="24" stroke={line} strokeWidth="1.2" />
        {[
          [6, 2, good],
          [52, 2, crit]
        ].map(([x, y, c], i) => (
          <g key={i}>
            <line x1={Number(x) + 19} x2={Number(x) + 19} y1={Number(y) + 16} y2={24} stroke={line} />
            <rect x={Number(x)} y={Number(y)} width="38" height="16" rx="3" fill="#fff" stroke="#d5d9e0" />
            <rect x={Number(x) + 3} y={Number(y) + 3.5} width="9" height="9" rx="2" fill={String(c)} fillOpacity=".14" />
            <rect x={Number(x) + 15} y={Number(y) + 4} width="15" height="2.6" rx="1.3" fill={ink} />
            <rect x={Number(x) + 15} y={Number(y) + 9} width="11" height="2" rx="1" fill="#9aa1ad" />
            <circle cx={Number(x) + 19} cy="24" r="2" fill={String(c)} />
          </g>
        ))}
        <rect x="70" y="30" width="16" height="7" rx="3.5" fill="#fff" stroke={crit} />
      </svg>
    );
  return (
    <svg viewBox="0 0 96 40" width="100%" height="40" aria-hidden="true">
      <line x1="4" x2="92" y1="10" y2="10" stroke="#bec2ca" strokeWidth="1.5" />
      {[
        [24, '#2a78d6', 0],
        [56, '#e34948', 0],
        [62, '#e34948', 1]
      ].map(([x, c, row], i) => (
        <g key={i}>
          <line x1={Number(x)} x2={Number(x)} y1="10" y2={16 + Number(row) * 10} stroke={String(c)} />
          <rect x={Number(x) - 10} y={16 + Number(row) * 10} width="20" height="7" rx="1.5" fill="#fff" stroke={String(c)} />
          <circle cx={Number(x)} cy="10" r="2.4" fill={String(c)} />
        </g>
      ))}
    </svg>
  );
};

/** The 2 x 2 picker of the drawings (radio group). */
export const TimelineStylePicker: React.FC<{
  value: TimelineStyleName;
  options: Array<{ value: TimelineStyleName; label: string; hint: string }>;
  label: string;
  onChange: (value: TimelineStyleName) => void;
}> = ({ value, options, label, onChange }) => (
  <div role="radiogroup" aria-label={label} data-timeline-style-picker="" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
    {options.map(st => (
      <button
        key={st.value}
        type="button"
        role="radio"
        aria-checked={value === st.value}
        data-timeline-style={st.value}
        onClick={() => onChange(st.value)}
        style={{
          textAlign: 'left',
          padding: 8,
          borderRadius: 'var(--apb-radius-sm)',
          cursor: 'pointer',
          background: 'var(--apb-surface, #fff)',
          border: value === st.value ? '1.5px solid var(--apb-primary, #2f5ba8)' : '1px solid var(--apb-border, #e8e9ec)',
          boxShadow: value === st.value ? '0 0 0 2px color-mix(in srgb, var(--apb-primary, #2f5ba8) 14%, transparent)' : 'none'
        }}
      >
        <TimelineStylePreview style={st.value} />
        <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--apb-heading, #16181d)', marginTop: 4 }}>{st.label}</span>
        <span style={{ display: 'block', fontSize: 11, lineHeight: 1.35, color: 'var(--apb-muted, #656c7a)' }}>{st.hint}</span>
      </button>
    ))}
  </div>
);

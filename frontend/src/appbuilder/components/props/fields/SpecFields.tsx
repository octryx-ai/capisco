import React from 'react';
import { ColorField } from '../ColorField';
import { PropField } from '../PropField';
import { PropGroup, PropRow } from '../PropRow';
import { SegmentedControl } from '../SegmentedControl';
import { ToggleField } from '../ToggleField';
import { ChoiceItem, FieldItem, Props, TextItem, isOnValue } from './fieldSpec';

export type Setter = (key: string, value: unknown) => void;

const textValue = (item: TextItem, props: Props) => {
  const value = props[item.key];
  return value === undefined || value === null || value === '' ? (item.fallback ?? '') : value;
};

const TextControl: React.FC<{ item: TextItem; props: Props; set: Setter }> = ({ item, props, set }) => {
  const value = textValue(item, props);
  const write = (text: string) => set(item.key, item.numberAs === 'number' && text !== '' ? Number(text) : text);
  const common = { value, placeholder: item.placeholder, disabled: item.disabled?.(props) };
  const control = item.kind === 'textarea' || item.kind === 'code'
    ? <textarea {...common} rows={item.rows || 3} className={item.kind === 'code' ? 'apb-prop-code' : undefined} spellCheck={item.kind !== 'code'}
      onChange={event => write(event.target.value)} />
    : <input {...common} type={item.kind === 'number' ? 'number' : 'text'} min={item.min} max={item.max} step={item.step} list={item.list}
      onChange={event => write(event.target.value)} />;
  return <PropField label={item.label} hint={item.hint} unit={item.unit}>{control}</PropField>;
};

const ChoiceControl: React.FC<{ item: ChoiceItem; props: Props; set: Setter }> = ({ item, props, set }) => {
  const stored = props[item.key];
  const value = stored === undefined || stored === null || stored === '' ? (item.fallback ?? '') : String(stored);
  if (item.kind === 'segmented') {
    return <SegmentedControl label={item.label} hint={item.hint} value={value} options={item.options} onChange={next => set(item.key, next)} />;
  }
  return (
    <PropField label={item.label} hint={item.hint}>
      <select value={value} onChange={event => set(item.key, event.target.value)}>
        {item.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        {value !== '' && !item.options.some(option => option.value === value) && <option value={value}>{value}</option>}
      </select>
    </PropField>
  );
};

/**
 * Renders a field spec (components/props/fields/fieldSpec) with the panel
 * primitives. Each control writes exactly one property through `set`, in the
 * stored format the spec names (text as typed, toggles as 'true'/'false').
 */
export const SpecFields: React.FC<{ items: FieldItem[]; props: Props; set: Setter }> = ({ items, props, set }) => (
  <>{items.map((item, index) => {
    if (item.when && !item.when(props)) return null;
    const key = 'key' in item ? item.key : `${item.kind}-${index}`;
    switch (item.kind) {
      case 'row':
        return <PropRow key={key} cols={item.cols || 2}><SpecFields items={item.items} props={props} set={set} /></PropRow>;
      case 'group':
        return <PropGroup key={key} title={item.title}><SpecFields items={item.items} props={props} set={set} /></PropGroup>;
      case 'note':
        return <p key={key} className={item.tone === 'warn' ? 'apb-prop-callout apb-prop-callout--warn' : 'apb-prop-note'}>{item.text}</p>;
      case 'custom':
        return <React.Fragment key={key}>{item.render(props, set)}</React.Fragment>;
      case 'toggle':
        return <ToggleField key={key} label={item.label} hint={item.hint} checked={isOnValue(item, props[item.key])}
          onChange={checked => set(item.key, item.boolean ? checked : checked ? 'true' : 'false')} />;
      case 'color':
        return <ColorField key={key} label={item.label} hint={item.hint} value={props[item.key] || ''} fallback={item.fallback}
          placeholder={item.placeholder} resettable={item.resettable} onChange={value => set(item.key, value)} />;
      case 'select':
      case 'segmented':
        return <ChoiceControl key={key} item={item} props={props} set={set} />;
      default:
        return <TextControl key={key} item={item} props={props} set={set} />;
    }
  })}</>
);

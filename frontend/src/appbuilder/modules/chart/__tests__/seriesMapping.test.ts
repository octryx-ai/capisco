/**
 * Code -> label and colour in a chart. These tests check the PLATFORM, not the contents of this
 * installation: the list below is invented (states of a shipment), and so are the codes.
 */
import { buildSeriesMapping } from '../seriesMapping';
import { MappingItemDto } from '../../../services/MappingListService';

/** Invented list: four states of a shipment, with maintained colours. */
const SHIPMENT_STATES: MappingItemDto[] = [
  { sourceValue: 'A', displayValue: 'Accepted', textValue: 'Accepted at counter', iconColor: '#0a7d2b', sortOrder: 0, isActive: true },
  { sourceValue: 'T', displayValue: 'In transit', textValue: 'In transit', iconColor: '#1d5fb8', sortOrder: 1, isActive: true },
  { sourceValue: 'D', displayValue: 'Delivered', textValue: 'Delivered', backgroundColor: '#155e2f', iconColor: '#ffffff', sortOrder: 2, isActive: true },
  // Disabled, but the data still contains the code - it has to stay resolvable.
  { sourceValue: 'X', displayValue: 'Cancelled', textValue: 'Cancelled', iconColor: '#8a1f1f', sortOrder: 3, isActive: false }
];

describe('buildSeriesMapping - label', () => {
  test('a code becomes the display text', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    expect(m.label('A')).toBe('Accepted');
    expect(m.label('T')).toBe('In transit');
  });

  test('an unknown code STAYS - it must not vanish or be invented', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    // The distribution query groups into collective values in one of its modes,
    // and those deliberately appear in no code list. Swallowing them would
    // delete bars.
    expect(m.label('Collected')).toBe('Collected');
    expect(m.label('99')).toBe('99');
  });

  test('a disabled item still resolves', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    expect(m.label('X')).toBe('Cancelled');
  });

  test('an item without display text falls back to the raw value, never to empty', () => {
    const m = buildSeriesMapping([{ sourceValue: 'A', displayValue: '   ' }])!;
    expect(m.label('A')).toBe('A');
  });

  test('several source values per item all match', () => {
    const m = buildSeriesMapping([
      { sourceValue: 'D', sourceValues: ['D', 'DLV', 'done'], displayValue: 'Delivered' }
    ])!;
    expect(m.label('D')).toBe('Delivered');
    expect(m.label('DLV')).toBe('Delivered');
    expect(m.label('done')).toBe('Delivered');
  });
});

describe('buildSeriesMapping - colour follows the VALUE, not the position', () => {
  test('the same code keeps the same colour regardless of its place', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    // This is exactly the difference to a palette slot: 'T' is the second item
    // of the list, but the colour hangs on the value - no matter whether it
    // shows up first, third or not at all in the chart.
    expect(m.color('T')).toBe('#1d5fb8');
    expect(m.color('A')).toBe('#0a7d2b');
  });

  test('background beats icon colour - a bar is an area', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    expect(m.color('D')).toBe('#155e2f');
  });

  test('an unknown code has no colour - the caller falls back', () => {
    const m = buildSeriesMapping(SHIPMENT_STATES)!;
    expect(m.color('Collected')).toBeUndefined();
  });

  test('an item without a maintained colour has no colour', () => {
    const m = buildSeriesMapping([{ sourceValue: 'A', displayValue: 'Accepted' }])!;
    expect(m.label('A')).toBe('Accepted');
    expect(m.color('A')).toBeUndefined();
  });

  test('text colour is the last maintained tone', () => {
    const m = buildSeriesMapping([{ sourceValue: 'A', displayValue: 'Accepted', textColor: '#333333' }])!;
    expect(m.color('A')).toBe('#333333');
  });
});

describe('buildSeriesMapping - without a list everything stays as before', () => {
  test('no items = no mapping', () => {
    // null is the signal to the tile: keep the previous behaviour. It is also
    // the state while the list is still loading.
    expect(buildSeriesMapping([])).toBeNull();
    expect(buildSeriesMapping(undefined)).toBeNull();
  });
});

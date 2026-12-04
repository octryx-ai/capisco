/**
 * Colour scale with a configurable lower/upper bound.
 * Without bounds the scale must look exactly as it did before.
 */
import React from 'react';
import { render } from '@testing-library/react';
import { ColorScaleRenderer, rescaleStops } from '../components/renderers/ColorScaleRenderer';

const stops = [
  { value: 0, color: '#16a34a' },
  { value: 50, color: '#d97706' },
  { value: 100, color: '#dc2626' }
];

describe('rescaleStops', () => {
  test('without bounds the stops stay unchanged', () => {
    expect(rescaleStops(stops)).toEqual(stops);
  });

  test('stretches 0/50/100 over a range of 0-1000', () => {
    expect(rescaleStops(stops, 0, 1000).map((stop) => stop.value)).toEqual([0, 500, 1000]);
  });

  test('one bound alone moves only that side', () => {
    expect(rescaleStops(stops, undefined, 1000).map((stop) => stop.value)).toEqual([0, 500, 1000]);
    expect(rescaleStops(stops, -100, undefined).map((stop) => stop.value)).toEqual([-100, 0, 100]);
  });

  test('degenerate configurations stay untouched', () => {
    const single = [{ value: 5, color: '#000000' }];
    expect(rescaleStops(single, 0, 1000)).toEqual(single);
    const flat = [{ value: 5, color: '#000000' }, { value: 5, color: '#ffffff' }];
    expect(rescaleStops(flat, 0, 1000)).toEqual(flat);
  });
});

const renderScale = (value: number, userProvidedParams: Record<string, any>) =>
  render(
    <ColorScaleRenderer
      {...({ value, colDef: { field: 'value', userProvidedParams } } as any)}
    />
  );

const backgroundOf = (container: HTMLElement) =>
  (container.firstElementChild as HTMLElement).style.backgroundColor;

describe('ColorScaleRenderer', () => {
  const colorStops = stops.map((stop) => ({ value: String(stop.value), color: stop.color }));

  test('without bounds values above 100 stay on the last colour', () => {
    const { container } = renderScale(500, { colorStops });
    expect(backgroundOf(container)).toBe('rgb(220, 38, 38)');
  });

  test('with a range of 0-1000, 500 sits in the middle of the ramp', () => {
    const { container } = renderScale(500, { colorStops, colorScaleMin: 0, colorScaleMax: 1000 });
    expect(backgroundOf(container)).toBe('rgb(217, 119, 6)');
  });

  test('with a range of 0-1000 the upper bound keeps the last colour', () => {
    const { container } = renderScale(1000, { colorStops, colorScaleMin: 0, colorScaleMax: 1000 });
    expect(backgroundOf(container)).toBe('rgb(220, 38, 38)');
  });

  test('unchanged rendering for 0-100 without bounds', () => {
    const { container } = renderScale(50, { colorStops });
    expect(backgroundOf(container)).toBe('rgb(217, 119, 6)');
    expect(container.textContent).toBe('50');
  });
});

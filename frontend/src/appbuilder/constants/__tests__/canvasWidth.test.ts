import {
  DEFAULT_CANVAS_MAX_WIDTH,
  DEFAULT_CANVAS_MAX_WIDTH_TYPE,
  resolveCanvasMaxWidth
} from '../grid';

describe('canvas width from the page settings', () => {
  it('uses the full width by default', () => {
    expect(DEFAULT_CANVAS_MAX_WIDTH).toBe(100);
    expect(DEFAULT_CANVAS_MAX_WIDTH_TYPE).toBe('%');
    expect(resolveCanvasMaxWidth(undefined, undefined).css).toBe('100%');
  });

  it.each(['', '   ', '0', 'none', 'NONE', null])('treats %p as full width', (value) => {
    const resolved = resolveCanvasMaxWidth(value as any, 'px');
    expect(resolved.css).toBe('100%');
    expect(resolved.value).toBe('100');
    expect(resolved.unit).toBe('%');
  });

  it('leaves a stored width unchanged', () => {
    expect(resolveCanvasMaxWidth('1292', 'px').css).toBe('1292px');
    expect(resolveCanvasMaxWidth('80', '%').css).toBe('80%');
    expect(resolveCanvasMaxWidth(90, 'vw').css).toBe('90vw');
  });

  it('still assumes px for a stored number without a unit', () => {
    // Existing layouts stored only the number - those must not jump.
    expect(resolveCanvasMaxWidth('1292', undefined).css).toBe('1292px');
  });
});

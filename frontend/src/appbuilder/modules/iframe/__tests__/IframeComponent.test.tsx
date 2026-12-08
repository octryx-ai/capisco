import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { setPageParam } from '../../../utils/pageParams';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { IframeComponent } from '../IframeComponent';

const frame = (properties: Record<string, unknown>) =>
  render(<IframeComponent component={{ id: 'f', type: 'iframe', content: 'App', properties } as any} editMode={false} />);

describe('IframeComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fills the window below its top edge when fill is window', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 200 } as DOMRect);
    frame({ url: 'https://app.example/lab', fill: 'window', sandbox: 'false' });
    expect((screen.getByTitle('App') as HTMLIFrameElement).style.height).toBe('776px');
  });

  it('keeps the configured height otherwise', () => {
    frame({ url: 'https://app.example/lab', height: '600px' });
    expect((screen.getByTitle('App') as HTMLIFrameElement).style.height).toBe('600px');
  });

  it('asks for full screen on the widget and offers the way back', () => {
    const request = vi.fn().mockResolvedValue(undefined);
    HTMLElement.prototype.requestFullscreen = request;
    frame({ url: 'https://app.example/lab' });
    fireEvent.click(screen.getByTitle('Full screen'));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('hides the embedding hint for apps that allow embedding', () => {
    frame({ url: 'https://app.example/lab', showHint: 'false' });
    expect(screen.queryByText(/forbids embedding/)).toBeNull();
    frame({ url: 'https://app.example/lab' });
    expect(screen.getByText(/forbids embedding/)).toBeTruthy();
  });

  it('waits for a missing value and loads once a button writes it into the page parameter', () => {
    (window as any).appBuilderPageParams = {};
    frame({ url: '${param.lab}' });
    expect(screen.queryByTitle('App')).toBeNull();
    act(() => { setPageParam('lab', '/notebooks/hub/capisco-login?ticket=x'); });
    expect((screen.getByTitle('App') as HTMLIFrameElement).getAttribute('src')).toBe('/notebooks/hub/capisco-login?ticket=x');
  });
});

describe('IframeComponent without its value yet', () => {
  it('shows no waiting notice when hints are off', async () => {
    const { render, screen } = await import('@testing-library/react');
    const React = await import('react');
    const { IframeComponent } = await import('../IframeComponent');
    render(React.createElement(IframeComponent as any, {
      component: { id: 'f', type: 'iframe', content: 'Lab', properties: { url: '${param.lab}', showHint: 'false' } },
      editMode: false
    }));
    expect(screen.queryByText(/Waiting for values/)).toBeNull();
  });
});

describe('IframeComponent filling the window once its address arrives', () => {
  it('measures again when the frame appears', async () => {
    const { render, screen, act } = await import('@testing-library/react');
    const React = await import('react');
    const { IframeComponent } = await import('../IframeComponent');
    const { setPageParam } = await import('../../../utils/pageParams');
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 200 } as DOMRect);
    const component = { id: 'f', type: 'iframe', content: 'Lab', properties: { url: '${param.lab}', fill: 'window', sandbox: 'false' } };
    const view = render(React.createElement(IframeComponent as any, { component, editMode: false }));
    await act(async () => { setPageParam('lab', 'https://app.example/lab'); window.dispatchEvent(new Event('page-param-changed')); });
    view.rerender(React.createElement(IframeComponent as any, { component: { ...component }, editMode: false }));
    expect((screen.getByTitle('Lab') as HTMLIFrameElement).style.height).toBe('776px');
  });
});

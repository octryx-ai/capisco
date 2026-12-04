import React from 'react';
import { translate } from '../../utils/translate';

/**
 * Catches a crash inside ONE tile, so a single faulty component does not unmount the whole page and leave a white surface.
 * The user sees a box with the tile type and the error message instead, enough to find the setting that triggers it.
 */
interface Props {
  tileType?: string;
  children?: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class WidgetBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Into the log, so the cause stays findable
    console.error(`[${this.props.tileType || 'Widget'}] crashed:`, error, info.componentStack);
  }

  render() {
    if (!this.state.error) return <>{this.props.children}</>;
    return (
      <div style={{
        height: '100%', padding: '12px', boxSizing: 'border-box',
        border: '1px solid #fecaca', borderRadius: 'var(--apb-radius)', background: '#fdf3f3',
        color: '#821f1f', fontSize: '12px', overflow: 'auto'
      }}>
        <div style={{ fontWeight: 600, marginBottom: '4px' }}>
          {this.props.tileType ? `${this.props.tileType}: ` : ''}
          {translate('editor.tileFailed', 'This tile could not be drawn')}
        </div>
        <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: '11px' }}>
          {this.state.error.message}
        </div>
        <div style={{ marginTop: '6px', color: '#9d2525' }}>
          {translate('editor.otherTilesUnaffected', 'The other tiles on the page are not affected.')}
        </div>
      </div>
    );
  }
}

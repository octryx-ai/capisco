import type { GraphStyleName } from './graphPresets';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GraphViewerState, densityTuning, layoutFromDefault, parseDensity, toolbarMode, toolbarPosition } from './GraphControls';
import { isOn } from './graphViewOptions';

interface UseGraphViewerStateOptions {
  props: Record<string, any>;
  layoutName: string;
  preset: GraphStyleName;
  presetRef: React.MutableRefObject<GraphStyleName>;
}

export function useGraphViewerState({ props, layoutName, preset, presetRef }: UseGraphViewerStateOptions) {
  const tbMode = toolbarMode(props.toolbar, props.controlPanel);
  const tbPosition = toolbarPosition(props.toolbarPosition);
  const baseScale = Math.max(0.5, Math.min(2.5, Number(props.nodeScale) || 1));
  const initialViewer = useMemo<GraphViewerState>(() => {
    const density = parseDensity(props.densityDefault);
    return {
      layout: layoutFromDefault(props.layoutDefault) || layoutName,
      // Unset: the style's own default (solid draws arcs, outline and card straight lines, classic as always)
      curve:
        props.edgeCurve === 'straight' || props.edgeCurve === 'curved' ? props.edgeCurve : preset === 'outline' || preset === 'card' ? 'straight' : 'curved',
      nodeLabels: isOn(props.showNodeLabels, true),
      edgeLabels: isOn(props.showEdgeLabels, true),
      maxEdges: Math.max(0, parseInt(String(props.maxEdges || '0'), 10) || 0),
      density,
      ...densityTuning(density, preset, baseScale)
    };
  }, [layoutName, preset, props.edgeCurve, props.showNodeLabels, props.showEdgeLabels, props.maxEdges, baseScale, props.densityDefault, props.layoutDefault]);
  const [viewer, setViewer] = useState<GraphViewerState>(initialViewer);
  // A changed configuration (builder) starts the viewer over from it
  useEffect(() => setViewer(initialViewer), [initialViewer]);
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  const changeViewer = useCallback(
    (patch: Partial<GraphViewerState>) =>
      setViewer(prev => {
        const next = { ...prev, ...patch };
        return patch.density ? { ...next, ...densityTuning(patch.density, presetRef.current, baseScale) } : next;
      }),
    [baseScale]
  );
  const [minimapOn, setMinimapOn] = useState(() => isOn(props.minimap, false));
  useEffect(() => setMinimapOn(isOn(props.minimap, false)), [props.minimap]);
  const [cyVersion, setCyVersion] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  return {
    viewer,
    viewerRef,
    setCyVersion,
    tbPosition,
    fullscreen,
    tbMode,
    changeViewer,
    setFullscreen,
    minimapOn,
    setMinimapOn,
    initialViewer,
    cyVersion
  };
}

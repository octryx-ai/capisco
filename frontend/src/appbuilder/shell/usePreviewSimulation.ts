import { useEffect, useState } from 'react';
import type { PreviewSimulationState } from '../components/panels/PreviewSimulatorBar';

const clearSimulationGlobals = () => {
  delete (window as any).__capiscoSimulatedRoles;
  delete (window as any).__capiscoSimulatedParams;
};

/**
 * Preview role and parameter simulator: mirrors the simulation into window globals only in preview mode.
 * The returned key changes on every update so the preview canvas remounts with the new values.
 */
export const usePreviewSimulation = (mode: string) => {
  const [previewSimulation, setPreviewSimulation] = useState<PreviewSimulationState>({ simulatedRole: null, params: {} });
  const [previewSimKey, setPreviewSimKey] = useState<number>(0);

  useEffect(() => {
    if (mode !== 'preview') {
      clearSimulationGlobals();
      return undefined;
    }
    if (previewSimulation.simulatedRole) {
      (window as any).__capiscoSimulatedRoles = [previewSimulation.simulatedRole];
    } else {
      delete (window as any).__capiscoSimulatedRoles;
    }
    const cleanParams = Object.fromEntries(
      Object.entries(previewSimulation.params).filter(([, v]) => v !== '')
    );
    if (Object.keys(cleanParams).length > 0) {
      (window as any).__capiscoSimulatedParams = cleanParams;
    } else {
      delete (window as any).__capiscoSimulatedParams;
    }
    setPreviewSimKey((n) => n + 1);
    return clearSimulationGlobals;
  }, [mode, previewSimulation]);

  return { previewSimulation, setPreviewSimulation, previewSimKey };
};

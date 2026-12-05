import { useCallback, useEffect } from 'react';
import type { TFunc } from '../../utils/translateFunction';
import type { Container, ContainerComponent } from '../../appbuilder/types';
import type { HeaderFooterBlockType } from '../model/types';
import type { Selection } from '../print/ReportDocument';
import { bodyBlock } from '../blocks/registry';
import { duplicateBlock, findBlock, insertBlock, moveBlock, removeBlock, type BlockRef } from '../blocks/bodyOps';
import { MAX_SLOT_BLOCKS } from '../model/defaults';
import type { useReportWorkspace } from './useReportWorkspace';

const isTyping = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

interface ReportBodyEditingInput {
  ws: ReturnType<typeof useReportWorkspace>;
  selection: Selection | null;
  setSelection: (selection: Selection | null) => void;
  setTab: (tab: 'page' | 'block' | 'data') => void;
  mode: 'edit' | 'page';
  setMode: (mode: 'edit' | 'page') => void;
  setNotice: (notice: string | null) => void;
  t: TFunc;
}

/** Editing the report body and bands: add, update, move, duplicate and remove blocks, plus the keyboard shortcuts for them. */
export function useReportBodyEditing({ ws, selection, setSelection, setTab, mode, setMode, setNotice, t }: ReportBodyEditingInput) {
  const { report, containers } = ws;
  const after: BlockRef | null = selection?.kind === 'block' ? { containerId: selection.containerId, componentId: selection.componentId } : null;
  const addBlock = useCallback(
    (key: string, target: BlockRef | null = after) => {
      const def = bodyBlock(key);
      if (!def) return;
      const made = def.create();
      // into a selected section: as one of its columns' blocks
      const section = target && !target.componentId ? containers.find(c => c.id === target.containerId && c.layoutType === 'columns') : undefined;
      if (section && made.component) {
        const next = containers.map(c =>
          c.id === section.id
            ? { ...c, components: [...c.components, { ...made.component!, column: c.components.length % (Number(c.columnCount) || 2), columnSpan: 1 }] }
            : c
        );
        ws.setContainers(next);
        setSelection({ kind: 'block', containerId: section.id, componentId: made.component.id });
      } else {
        const next = insertBlock(containers, made, target);
        ws.setContainers(next);
        if (made.component) {
          const found = findBlock(next, made.component.id);
          if (found) setSelection({ kind: 'block', containerId: found.container.id, componentId: made.component.id });
        } else if (made.container) {
          setSelection({ kind: 'block', containerId: made.container.id });
        }
      }
      setTab('block');
      setMode('edit');
    },
    [after, containers, ws, setSelection]
  );

  const addBandBlock = useCallback(
    (type: string, band: 'header' | 'footer' = selection?.kind === 'band' ? selection.band : 'header', slot: 'left' | 'center' | 'right' = 'right') => {
      const target = report[band];
      if (target[slot].length >= MAX_SLOT_BLOCKS) {
        setNotice(t('reports.band.full', { defaultValue: 'At most 5 blocks per slot.' }));
        return;
      }
      ws.setReport({
        ...report,
        [band]: { ...target, height: target.height || (band === 'header' ? 14 : 12), [slot]: [...target[slot], { type: type as HeaderFooterBlockType }] }
      });
      setSelection({ kind: 'band', band });
      setTab('block');
    },
    [report, ws, selection, setSelection, t]
  );

  const updateComponent = useCallback(
    (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => {
      const next = containers.map(c =>
        c.id !== containerId ? c : { ...c, components: c.components.map(x => (x.id === componentId ? { ...x, ...updates } : x)) }
      );
      ws.setContainers(next);
    },
    [containers, ws]
  );
  const updateContainer = useCallback(
    (containerId: string, updates: Partial<Container>) => {
      ws.setContainers(containers.map(c => (c.id === containerId ? { ...c, ...updates } : c)));
    },
    [containers, ws]
  );

  const move = useCallback(
    (direction: -1 | 1) => {
      if (after) ws.setContainers(moveBlock(containers, after, direction));
    },
    [after, containers, ws]
  );
  const duplicate = useCallback(() => {
    if (!after) return;
    const result = duplicateBlock(containers, after);
    ws.setContainers(result.containers);
    setSelection({ kind: 'block', ...result.copy });
  }, [after, containers, ws, setSelection]);
  const remove = useCallback(() => {
    if (!after) return;
    ws.setContainers(removeBlock(containers, after));
    setSelection(null);
  }, [after, containers, ws, setSelection]);

  // ---- keyboard: Delete, Alt+arrows, Ctrl+Z / Ctrl+Y, Ctrl+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void ws.save();
        return;
      }
      if (isTyping(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) ws.redo();
        else ws.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        ws.redo();
        return;
      }
      if (!after || mode !== 'edit') return;
      if (e.key === 'Delete') {
        e.preventDefault();
        remove();
      } else if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        move(-1);
      } else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        move(1);
      } else if (e.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [after, mode, ws, remove, move, setSelection]);

  return { after, addBlock, addBandBlock, updateComponent, updateContainer, move, duplicate, remove };
}

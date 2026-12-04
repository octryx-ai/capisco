import type { Container, ContainerComponent } from '../../appbuilder/types';
import { newId } from '../model/defaults';
import { newSection } from './registry';

/**
 * Editing the report body: pure functions over the page's containers. A full-width container is a run of blocks
 * one below the other (each block its own flow item); a columns container is one "section" (side by side, moved
 * whole at a page end).
 */

export interface BlockRef {
  containerId: string;
  componentId?: string;
}

export interface FlowEntry {
  /** The component id, or the container id for a columns section. */
  key: string;
  containerId: string;
  component?: ContainerComponent;
  section?: Container;
}

export const isSection = (container: Container): boolean => container.layoutType === 'columns';

/** The body in reading order. */
export const flowOrder = (containers: Container[]): FlowEntry[] => {
  const out: FlowEntry[] = [];
  containers.forEach(container => {
    if (isSection(container)) {
      out.push({ key: container.id, containerId: container.id, section: container });
      return;
    }
    (container.components || []).forEach(component => out.push({ key: component.id, containerId: container.id, component }));
  });
  return out;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** Empty full-width runs disappear; at least one stays so there is somewhere to drop. */
const tidy = (containers: Container[]): Container[] => {
  const kept = containers.filter(c => isSection(c) || (c.components || []).length > 0);
  return kept.length > 0 ? kept : [newSection('full-width')];
};

/**
 * Inserts a block after `after` (a component, or the end of a container); without a reference at the end of the
 * body. A section splits the run it lands in, so it appears exactly after the selected block.
 */
export const insertBlock = (
  containers: Container[],
  block: { component?: ContainerComponent; container?: Container },
  after: BlockRef | null
): Container[] => {
  const next = clone(containers);
  if (block.container) {
    const section = clone(block.container);
    if (!after) return tidy([...next, section]);
    const index = next.findIndex(c => c.id === after.containerId);
    if (index < 0) return tidy([...next, section]);
    const target = next[index];
    if (!isSection(target) && after.componentId) {
      const at = target.components.findIndex(c => c.id === after.componentId);
      const tail = target.components.slice(at + 1);
      if (at >= 0 && tail.length > 0) {
        target.components = target.components.slice(0, at + 1);
        const rest: Container = { ...newSection('full-width'), components: tail };
        next.splice(index + 1, 0, section, rest);
        return tidy(next);
      }
    }
    next.splice(index + 1, 0, section);
    return tidy(next);
  }
  const component = block.component ? clone(block.component) : null;
  if (!component) return next;
  const target = after ? next.find(c => c.id === after.containerId) : undefined;
  if (target) {
    const at = after?.componentId ? target.components.findIndex(c => c.id === after.componentId) : -1;
    if (isSection(target) && !after?.componentId) {
      // after a section: into the run that follows it, or a new run
      const index = next.indexOf(target);
      const following = next[index + 1];
      if (following && !isSection(following)) following.components.unshift(component);
      else next.splice(index + 1, 0, { ...newSection('full-width'), components: [component] });
      return tidy(next);
    }
    if (at >= 0) target.components.splice(at + 1, 0, component);
    else target.components.push(component);
    return tidy(next);
  }
  const last = next[next.length - 1];
  if (last && !isSection(last)) last.components.push(component);
  else next.push({ ...newSection('full-width'), components: [component] });
  return tidy(next);
};

export const removeBlock = (containers: Container[], ref: BlockRef): Container[] => {
  if (!ref.componentId) return tidy(clone(containers).filter(c => c.id !== ref.containerId));
  return tidy(clone(containers).map(c => c.id === ref.containerId
    ? { ...c, components: c.components.filter(x => x.id !== ref.componentId) }
    : c));
};

/** A copy right after the original (new ids; a section's blocks get new ids too). */
export const duplicateBlock = (containers: Container[], ref: BlockRef): { containers: Container[]; copy: BlockRef } => {
  const source = containers.find(c => c.id === ref.containerId);
  if (!source) return { containers, copy: ref };
  if (!ref.componentId) {
    const copy: Container = { ...clone(source), id: newId('rs'), components: source.components.map(x => ({ ...clone(x), id: newId('rb') })) };
    return { containers: insertBlock(containers, { container: copy }, { containerId: source.id }), copy: { containerId: copy.id } };
  }
  const original = source.components.find(x => x.id === ref.componentId);
  if (!original) return { containers, copy: ref };
  const copy = { ...clone(original), id: newId('rb') };
  return { containers: insertBlock(containers, { component: copy }, ref), copy: { containerId: source.id, componentId: copy.id } };
};

/**
 * Moves a block one place up (-1) or down (+1) in reading order: inside a run it swaps with its neighbour, at a run's
 * edge it hops over the neighbouring section. Sections move as a whole.
 */
export const moveBlock = (containers: Container[], ref: BlockRef, direction: -1 | 1): Container[] => {
  const next = clone(containers);
  const index = next.findIndex(c => c.id === ref.containerId);
  if (index < 0) return containers;
  if (!ref.componentId || isSection(next[index]) && !ref.componentId) {
    const to = index + direction;
    if (to < 0 || to >= next.length) return containers;
    [next[index], next[to]] = [next[to], next[index]];
    return tidy(next);
  }
  const run = next[index];
  const at = run.components.findIndex(c => c.id === ref.componentId);
  if (at < 0) return containers;
  // inside a section the order of its columns' blocks
  const to = at + direction;
  if (to >= 0 && to < run.components.length) {
    [run.components[at], run.components[to]] = [run.components[to], run.components[at]];
    return tidy(next);
  }
  if (isSection(run)) return containers;
  const [moved] = run.components.splice(at, 1);
  const neighbour = next[index + direction];
  if (!neighbour) { run.components.splice(at, 0, moved); return containers; }
  if (!isSection(neighbour)) {
    if (direction < 0) neighbour.components.push(moved); else neighbour.components.unshift(moved);
    return tidy(next);
  }
  // hop over the section: into the run beyond it, or a new run right after it
  const beyond = next[index + 2 * direction];
  if (beyond && !isSection(beyond)) {
    if (direction < 0) beyond.components.push(moved); else beyond.components.unshift(moved);
  } else {
    next.splice(direction < 0 ? index - 1 : index + 2, 0, { ...newSection('full-width'), components: [moved] });
  }
  return tidy(next);
};

/** Finds a component wherever it is. */
export const findBlock = (containers: Container[], componentId: string): { container: Container; component: ContainerComponent } | null => {
  for (const container of containers) {
    const component = (container.components || []).find(c => c.id === componentId);
    if (component) return { container, component };
  }
  return null;
};

/** The body of a new report: one empty run. */
export const emptyBody = (): Container[] => [newSection('full-width')];

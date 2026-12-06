import React from 'react';
import { useTranslation } from 'react-i18next';
import { ALL_WORKSPACES, groupByOwner, Owned, PickedWorkspace } from './ownershipGroups';
import './workspaceOwnership.css';

interface Props<T extends Owned> {
  items: T[];
  picked: PickedWorkspace;
  render: (item: T) => React.ReactNode;
  /** Table body rows (a heading row spanning the columns) or plain blocks. */
  colSpan?: number;
}

const useHeadings = (picked: PickedWorkspace) => {
  const { t } = useTranslation();
  return {
    own: picked === ALL_WORKSPACES
      ? t('ownership.group.workspaces', { defaultValue: 'Workspace objects' })
      : t('ownership.group.thisWorkspace', { defaultValue: 'This workspace' }),
    global: t('ownership.group.global', { defaultValue: 'Global' })
  };
};

/** A builder list in two groups: the picked workspace's own objects, then the Global ones it may use. */
function OwnedGroups<T extends Owned>({ items, picked, render, colSpan }: Props<T>) {
  const headings = useHeadings(picked);
  const { own, global } = groupByOwner(items, picked);
  const heading = (text: string, count: number) => colSpan
    ? <tr className="own-group-row"><td colSpan={colSpan}>{text} · {count}</td></tr>
    : <div className="own-group-head">{text} · {count}</div>;
  return (
    <>
      {own.length > 0 && heading(headings.own, own.length)}
      {own.map(render)}
      {global.length > 0 && heading(headings.global, global.length)}
      {global.map(render)}
    </>
  );
}

export default OwnedGroups;

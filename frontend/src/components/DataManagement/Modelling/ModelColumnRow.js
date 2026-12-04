import React from 'react';
import { ArrowRight, KeyRound, Trash2 } from 'lucide-react';
import { splitColumn } from './columnDefinition';
import ColumnTypePicker from './ColumnTypePicker';

/** One column of a table card: pick-up handle, reference link, type, not null and removal. */
export default function ModelColumnRow({ table, column, link, dragged, setDragged, setHighlight,
                                         ownTypes, editColumn, removeObject }) {
  const parts = splitColumn(column.definition);
  const short = column.name.split('.').pop();
  const isKey = table.constraints.some(c =>
    c.facts?.type === 'p' && new RegExp(`\\b${short}\\b`).test(c.definition));
  const pickedUp = dragged && dragged.name === column.name;
  return (
    <tr draggable
      onDragStart={() => setDragged(column)}
      onDragEnd={() => setDragged(null)}
      className="hover:bg-gray-50 dark:hover:bg-gray-700/40 cursor-grab
        transition-colors">
      <td className="px-4 py-2 align-top">
        <button type="button"
          onClick={() => setDragged(pickedUp ? null : column)}
          title={pickedUp
            ? 'Picked up - click a table to point at its key'
            : 'Pick up, then click another table to point at its key'}
          className={`flex items-center gap-2 rounded px-1.5 -mx-1 py-0.5
            text-gray-900 dark:text-gray-100 ${
            pickedUp
              ? 'bg-blue-100 ring-1 ring-blue-500 dark:bg-blue-900/40'
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
          {isKey && <KeyRound className="w-3 h-3 text-amber-600" />}
          {short}
        </button>
        {/* Under the name, not beside it: beside a long name the reference gets clipped. */}
        {link && (
          <button type="button"
            onClick={e => {
              e.stopPropagation();
              setHighlight(link.table);
            }}
            title={`points at ${link.table}.${link.column}`}
            className="btn-link gap-1 text-[11px] font-mono truncate">
            <ArrowRight className="w-3 h-3" />
            {link.table}.
            {link.column}
          </button>
        )}
      </td>
      {/* eslint-disable-next-line house/no-loose-chrome -- an inline editor - the input fills the cell, the cell adds nothing */}
      <td className="px-1 py-1">
        <ColumnTypePicker value={parts.type} ownTypes={ownTypes}
          onChange={next => editColumn(column.name, { type: next })} />
      </td>
      {/* eslint-disable-next-line house/no-loose-chrome -- an inline editor - the input fills the cell, the cell adds nothing */}
      <td className="px-1 py-1">
        <label className="text-xs flex items-center gap-2
          text-gray-600 dark:text-gray-300 whitespace-nowrap">
          <input type="checkbox" checked={parts.notNull}
            onChange={e => editColumn(column.name, { notNull: e.target.checked })}
            className="rounded shrink-0" />
          not null
        </label>
      </td>
      {/* eslint-disable-next-line house/no-loose-chrome -- an inline editor - the input fills the cell, the cell adds nothing */}
      <td className="px-1 py-1">
        <button onClick={() => removeObject(column)} title="Take out of the model"
          className="btn-icon !p-1.5 hover:!text-red-600">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
}

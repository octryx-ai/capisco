import React from 'react';
import { KeyRound, Layers, ListTree, Plus, Table2, X } from 'lucide-react';
import ModelColumnRow from './ModelColumnRow';
import PartitionPolicyStrip from './PartitionPolicyStrip';

/** One table of the model: its columns, its partition policy and its keys and indexes. */
export default function ModelTableCard({ table, links, ownTypes, highlight, setHighlight, dragged,
                                         setDragged, dropOn, addColumn, editColumn, removeObject,
                                         setPolicy }) {
  return (
    <div
      onDragOver={e => { if (dragged) e.preventDefault(); }}
      onDrop={() => dropOn(table.name)}
      onClick={() => { if (dragged && dragged.facts?.table !== table.name) dropOn(table.name); }}
      className={`cx-table-card transition-colors ${
        dragged && dragged.facts?.table !== table.name
          ? 'ring-2 ring-blue-500 cursor-copy'
          : highlight === table.name ? 'ring-2 ring-blue-400' : ''}`}>
      <div className="data-management-sectionbar flex items-center gap-2">
        {table.facts?.partitioned
          ? <Layers className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          : <Table2 className="w-4 h-4 text-gray-500 dark:text-gray-400" />}
        <span className="font-semibold text-sm text-gray-900 dark:text-gray-100">
          {table.name}
        </span>
        {table.facts?.partitioned && (
          <span className="badge badge-neutral font-mono">
            {table.facts.partitionKey}
          </span>
        )}
        <span className="ml-auto text-xs text-gray-500 dark:text-gray-400 tabular-nums">
          {table.facts?.approxRows >= 0
            ? `${table.facts.approxRows.toLocaleString()} rows` : ''}
        </span>
        <button onClick={() => addColumn(table.name)} title="Add a column"
          className="btn-icon !p-1.5"><Plus className="w-4 h-4" /></button>
      </div>

      {/* Fixed widths, so the type picker shrinks instead of pushing its neighbours off the card. */}
      <table className="w-full text-sm table-fixed">
        <colgroup>
          <col className="w-[30%]" />
          <col />
          <col className="w-[5.5rem]" />
          <col className="w-9" />
        </colgroup>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
          {table.columns.map(column => (
            <ModelColumnRow key={column.name} table={table} column={column}
              link={links[`${table.name}.${column.name.split('.').pop()}`]}
              dragged={dragged} setDragged={setDragged} setHighlight={setHighlight}
              ownTypes={ownTypes} editColumn={editColumn} removeObject={removeObject} />
          ))}
        </tbody>
      </table>

      {table.facts?.partitioned && (
        <PartitionPolicyStrip table={table} setPolicy={setPolicy} />
      )}

      {(table.constraints.length > 0 || table.indexes.length > 0
        || table.partitions.length > 0) && (
        <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700
          bg-gray-50 dark:bg-gray-900/30 text-xs space-y-2">
          {/* The column badge says THAT it points somewhere; this says exactly what was written. */}
          {table.constraints.filter(c => !c.facts?.inherited).map(c => (
            <div key={c.name} className="flex items-center gap-2
              text-gray-600 dark:text-gray-300">
              <KeyRound className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="font-mono truncate">{c.definition}</span>
              <button onClick={() => removeObject(c)} title="Take out of the model"
                className="btn-icon ml-auto shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {table.indexes.filter(i => !i.facts?.inherited).map(i => (
            <div key={i.name} className="flex items-center gap-2
              text-gray-600 dark:text-gray-300">
              <ListTree className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono truncate">{i.name}</span>
              {i.facts?.valid === false && (
                <span className="badge badge-danger">invalid</span>
              )}
              <button onClick={() => removeObject(i)} title="Take out of the model"
                className="btn-icon ml-auto shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {table.partitions.length > 0 && (
            <div className="text-gray-600 dark:text-gray-300 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              {table.partitions.length} partition(s):{' '}
              {table.partitions.map(p => p.name.split('/').pop()).join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

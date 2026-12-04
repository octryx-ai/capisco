import React, { useMemo, useState } from 'react';
import { ArrowRight, Info, Plus, Trash2 } from 'lucide-react';
import ModelTableCard from './ModelTableCard';

/** Where each column points, read out of the foreign keys so the link shows on the column itself. */
function readForeignKeyLinks(tables) {
  const out = {};
  tables.forEach(table =>
    table.constraints
      .filter(c => c.facts?.type === 'f')
      .forEach(c => {
        const parsed = /FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(c.definition || '');
        if (!parsed) return;
        parsed[1].split(',').forEach((column, i) => {
          const target = parsed[3].split(',')[i] || parsed[3].split(',')[0];
          out[`${table.name}.${column.trim()}`] = {
            table: parsed[2].trim().replace(/^.*\./, ''),
            column: target.trim(),
            inherited: c.facts?.inherited === true
          };
        });
      })
  );
  return out;
}

export default function ModelEditor({ tables, others, dragged, setDragged, dropOn, addTable, addColumn, editColumn, removeObject, setPolicy }) {
  const [highlight, setHighlight] = useState(null);
  // The schema's own types, offered first in the picker: a domain somebody wrote is the likely choice.
  const ownTypes = useMemo(() => others.filter(o => o.kind === 'TYPE').map(o => ({ name: o.name, kind: o.facts?.kind || 'type' })), [others]);

  const links = useMemo(() => readForeignKeyLinks(tables), [tables]);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={addTable} className="btn-outline btn-sm">
          <Plus className="w-4 h-4 mr-1.5" /> Table
        </button>
        {dragged ? (
          <span
            className="text-xs px-3 py-1.5 rounded-md border border-blue-300 bg-blue-50 text-blue-900 dark:bg-blue-900/30 dark:border-blue-700 dark:text-blue-200
            flex items-center gap-2"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span className="font-mono font-medium">{dragged.name}</span> is picked up - click the table it should point at.
            <button onClick={() => setDragged(null)} className="btn-link ml-1 underline">
              cancel
            </button>
          </span>
        ) : (
          <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
            <Info className="w-3.5 h-3.5" />
            Click a column to pick it up, then click another table to point at its key. Dragging does the same.
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {tables.map(table => (
          <ModelTableCard
            key={table.name}
            table={table}
            links={links}
            ownTypes={ownTypes}
            highlight={highlight}
            setHighlight={setHighlight}
            dragged={dragged}
            setDragged={setDragged}
            dropOn={dropOn}
            addColumn={addColumn}
            editColumn={editColumn}
            removeObject={removeObject}
            setPolicy={setPolicy}
          />
        ))}
      </div>

      {others.length > 0 && (
        <div className="mt-3 cx-table-card">
          <div className="data-management-sectionbar">
            <span className="data-management-kpi__label">Types, functions, triggers and sequences</span>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
            {others.map(o => (
              <li key={`${o.kind}:${o.name}`} className="px-4 py-3 flex items-start gap-3">
                <span className="badge badge-neutral shrink-0">{o.kind}</span>
                <div className="min-w-0">
                  <div
                    className="font-mono text-xs font-medium
                    text-gray-900 dark:text-gray-100"
                  >
                    {o.name}
                  </div>
                  <pre
                    className="text-[11px] text-gray-600 dark:text-gray-400
                    whitespace-pre-wrap break-all mt-1"
                  >
                    {String(o.definition).slice(0, 220)}
                  </pre>
                </div>
                <button onClick={() => removeObject(o)} title="Take out of the model" className="btn-icon !p-1.5 hover:!text-red-600 ml-auto shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

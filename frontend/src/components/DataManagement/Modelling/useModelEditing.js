import { useMemo } from 'react';
import { joinColumn, splitColumn } from './columnDefinition';

/**
 * Editing the model's objects: tables, columns, keys and partition policies. Every edit changes the
 * description only, never a database.
 */
export default function useModelEditing({ objects, change, ask, confirm, say, dragged, setDragged }) {
  const tables = useMemo(() => {
    const byName = {};
    objects.filter(o => o.kind === 'TABLE').forEach(t => {
      byName[t.name] = { ...t, columns: [], constraints: [], indexes: [], partitions: [] };
    });
    objects.forEach(o => {
      const table = o.facts?.table || (o.kind === 'PARTITION' ? o.facts?.parent : null);
      if (!table || !byName[table]) return;
      if (o.kind === 'COLUMN') byName[table].columns.push(o);
      if (o.kind === 'CONSTRAINT') byName[table].constraints.push(o);
      if (o.kind === 'INDEX') byName[table].indexes.push(o);
      if (o.kind === 'PARTITION') byName[table].partitions.push(o);
    });
    return Object.values(byName);
  }, [objects]);

  const others = useMemo(
    () => objects.filter(o => ['TYPE', 'FUNCTION', 'TRIGGER', 'SEQUENCE'].includes(o.kind)),
    [objects]
  );

  const editColumn = (name, patch) => {
    change(objects.map(o => {
      if (o.kind !== 'COLUMN' || o.name !== name) return o;
      const parts = { ...splitColumn(o.definition), ...patch };
      return { ...o, definition: joinColumn(parts) };
    }));
  };

  const addColumn = async (table) => {
    const name = await ask({ title: `New column on ${table}`, placeholder: 'column name',
      confirmText: 'Add' });
    if (!name) return;
    if (objects.some(o => o.kind === 'COLUMN' && o.name === `${table}.${name}`)) {
      say('error', `${table} already has a column called ${name}.`);
      return;
    }
    change([...objects, {
      kind: 'COLUMN', name: `${table}.${name}`, definition: 'text NULL', hash: '',
      facts: { table, position: 999 }
    }]);
  };

  const removeObject = async (object) => {
    // Removing only edits the description; saying so at the click matters more than in a heading.
    const ok = await confirm({
      title: `Take ${object.name} out of the model?`,
      message: 'This changes the description only. Nothing is dropped in any database:'
        + ' a plan leaves objects it does not know about alone unless removals are asked'
        + ' for and the name is typed.',
      confirmText: 'Take it out'
    });
    if (!ok) return;
    change(objects.filter(o => !(o.kind === object.kind && o.name === object.name)));
  };

  /**
   * The rule by which a partitioned table gets its next partitions, kept on the table. Modelling each
   * partition would make every environment drift the moment a month turns.
   */
  const setPolicy = (table, policy) => {
    change(objects.map(o => {
      if (o.kind !== 'TABLE' || o.name !== table) return o;
      const facts = { ...o.facts };
      if (policy === null) {
        delete facts.partitionPolicy;
      } else {
        facts.partitionPolicy = policy;
      }
      return { ...o, facts };
    }));
  };

  const addTable = async () => {
    const name = await ask({ title: 'New table', placeholder: 'table name',
      message: 'It starts with an id column and a primary key on it - the two things every'
        + ' table here has needed so far.', confirmText: 'Add' });
    if (!name) return;
    if (objects.some(o => o.kind === 'TABLE' && o.name === name)) {
      say('error', `There is already a table called ${name}.`);
      return;
    }
    change([...objects,
      { kind: 'TABLE', name, definition: 'TABLE', hash: '',
        facts: { partitioned: false, partitionKey: null, approxRows: 0, bytes: 0 } },
      { kind: 'COLUMN', name: `${name}.id`, definition: 'bigint NOT NULL', hash: '',
        facts: { table: name, position: 1 } },
      { kind: 'CONSTRAINT', name: `${name}.${name}_pkey`, definition: 'PRIMARY KEY (id)',
        hash: '', facts: { table: name, type: 'p', validated: true, inherited: false } }
    ]);
  };

  /**
   * Dropping a child's column onto another table makes a foreign key to that table's primary key.
   * The same code runs for pick-up-then-click, which unlike HTML5 drag can be driven in tests.
   */
  const dropOn = (targetTable) => {
    if (!dragged || dragged.facts?.table === targetTable) { setDragged(null); return; }
    const child = dragged.facts.table;
    const column = dragged.name.split('.').pop();
    const parentKey = objects.find(o => o.kind === 'CONSTRAINT'
      && o.facts?.table === targetTable && o.facts?.type === 'p');
    if (!parentKey) {
      say('error', `${targetTable} has no primary key to point at. Give it one first.`);
      setDragged(null);
      return;
    }
    const referenced = /\(([^)]*)\)/.exec(parentKey.definition)?.[1] || 'id';
    const name = `${child}_${column}_fkey`;
    if (objects.some(o => o.kind === 'CONSTRAINT' && o.name === `${child}.${name}`)) {
      say('error', 'That foreign key is already in the model.');
      setDragged(null);
      return;
    }
    change([...objects, {
      kind: 'CONSTRAINT', name: `${child}.${name}`,
      definition: `FOREIGN KEY (${column}) REFERENCES ${targetTable}(${referenced})`,
      hash: '', facts: { table: child, type: 'f', validated: true, inherited: false }
    }]);
    say('ok', `${child}.${column} now points at ${targetTable}(${referenced}). Plan it to see`
      + ' what proving the existing rows would cost.');
    setDragged(null);
  };

  return { tables, others, editColumn, addColumn, removeObject, setPolicy, addTable, dropOn };
}

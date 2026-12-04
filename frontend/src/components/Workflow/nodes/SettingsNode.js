import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { Shield, Clock, GitMerge, CalendarClock } from 'lucide-react';
import { translate } from '../../../appbuilder/utils/translate';

/**
 * Rendering for the nodes whose meaning lies in their setting, so a node never says only "Deadline".
 * The ESSENTIAL part is written on it: the awaited event, the assigned action, how many branches may run at once.
 */
const APPEARANCE = {
  auditNode: {
    icon: Shield, color: 'text-node-control-600', border: 'border-node-control-300', surface: 'bg-node-control-50',
    title: 'Audit Record',
    lines: (c) => [
      c.action,
      c.entityType && translate('componentProps.workflow.node.audit.on', 'on {{entity}}', { entity: c.entityType })
    ].filter(Boolean)
  },
  waitForEventNode: {
    icon: Clock, color: 'text-node-control-600', border: 'border-node-control-300', surface: 'bg-node-control-50',
    title: 'Wait for Event',
    lines: (c) => [
      c.eventName,
      c.correlationKey && translate('componentProps.workflow.node.wait.correlation', 'Correlation {{key}}', { key: c.correlationKey }),
      c.timeoutAt
        ? translate('componentProps.workflow.node.wait.deadlineFromCalendar', 'Deadline from the calendar')
        : c.timeoutMinutes
          ? translate('componentProps.workflow.node.wait.deadlineMinutes', 'Deadline {{n}} min.', { n: c.timeoutMinutes })
          : translate('componentProps.workflow.node.wait.noDeadline', 'no deadline')
    ].filter(Boolean)
  },
  parallelNode: {
    icon: GitMerge, color: 'text-node-flow-600', border: 'border-node-flow-300', surface: 'bg-node-flow-50',
    title: 'Parallel',
    lines: (c) => [translate('componentProps.workflow.node.parallel.atOnce', 'at most {{n}} at once', { n: c.maxConcurrency || 4 })]
  },
  deadlineNode: {
    icon: CalendarClock, color: 'text-node-control-600', border: 'border-node-control-300', surface: 'bg-node-control-50',
    title: 'Deadline',
    lines: (c) => [
      c.operation === 'BETWEEN'
        ? translate('componentProps.workflow.node.deadline.between', 'working days between')
        : c.operation === 'IS_OVERDUE'
          ? translate('componentProps.workflow.node.deadline.overdue', 'has it passed?')
          : translate('componentProps.workflow.node.deadline.workingDays', '{{n}} working day(s)', { n: c.workingDays || 1 }),
      c.calendar
    ].filter(Boolean)
  }
};

const SettingsNode = ({ data, type, isConnectable }) => {
  const style = APPEARANCE[type] || APPEARANCE.auditNode;
  const Icon = style.icon;
  const columnConfig = data?.configuration || {};
  const lines = style.lines(columnConfig);

  return (
    <div className={`px-3 py-2 rounded-md border-2 ${style.border} ${style.fill} min-w-[180px] `}>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} />

      <div className="flex items-center gap-2">
        <Icon size={16} className={style.color} />
        <div className="font-semibold text-sm">{data?.label || style.title}</div>
      </div>

      {lines.length > 0 && (
        <div className="mt-1 space-y-1">
          {lines.map((z, n) => (
            <div key={n} className="text-xs text-gray-600 font-mono truncate max-w-[220px]">{z}</div>
          ))}
        </div>
      )}

      {/* Make the named exits visible: with "Wait for Event" it decides
          whether the workflow handles the deadline at all. */}
      {type === 'waitForEventNode' && (
        <>
          <Handle type="source" position={Position.Bottom} id="event" style={{ left: '30%' }}
                  isConnectable={isConnectable} />
          <Handle type="source" position={Position.Bottom} id="timeout" style={{ left: '70%' }}
                  isConnectable={isConnectable} />
          <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-1">
            <span>event</span><span>timeout</span>
          </div>
        </>
      )}
      {type === 'parallelNode' && (
        <>
          <Handle type="source" position={Position.Bottom} id="branch" style={{ left: '30%' }}
                  isConnectable={isConnectable} />
          <Handle type="source" position={Position.Bottom} id="joined" style={{ left: '70%' }}
                  isConnectable={isConnectable} />
          <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-1">
            <span>branch</span><span>joined</span>
          </div>
        </>
      )}
      {type !== 'waitForEventNode' && type !== 'parallelNode' && (
        <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} />
      )}
    </div>
  );
};

export default memo(SettingsNode);

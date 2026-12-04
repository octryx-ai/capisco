import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Clock, X, Timer, Calendar, Zap } from 'lucide-react';

const TimerNode = ({ data, isConnectable, id }) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [showDeleteButton, setShowDeleteButton] = useState(false);
  const reactFlowInstance = useReactFlow();

  const handleDelete = event => {
    event.stopPropagation();

    if (reactFlowInstance) {
      reactFlowInstance.deleteElements({ nodes: [{ id }] });

      if (data.onDelete) {
        data.onDelete(id);
      }
    }
  };

  // Get timer configuration
  const configuration = data.configuration || {};
  const timerMode = configuration.timerMode || 'delay';
  const delayAmount = configuration.delayAmount || 1;
  const delayUnit = configuration.delayUnit || 'minutes';
  const scheduleType = configuration.scheduleType || 'delay';
  const priority = configuration.priority || 5;

  // Get appropriate icon based on mode and schedule type
  const getTimerIcon = () => {
    if (timerMode === 'delay') {
      return <Timer size={16} className="mr-2 text-node-control-700" />;
    } else if (scheduleType === 'daily') {
      return <Calendar size={16} className="mr-2 text-node-control-700" />;
    } else if (scheduleType === 'specific_time') {
      return <Clock size={16} className="mr-2 text-node-control-700" />;
    } else {
      return <Zap size={16} className="mr-2 text-node-control-700" />;
    }
  };

  // Format display text based on configuration
  const getDisplayText = () => {
    if (timerMode === 'delay') {
      return `${delayAmount} ${delayUnit}`;
    } else if (timerMode === 'schedule') {
      if (scheduleType === 'daily') {
        return `Daily ${configuration.dailyTime || '14:00'}`;
      } else if (scheduleType === 'specific_time') {
        const datetime = configuration.specificTime;
        if (datetime) {
          const date = new Date(datetime);
          return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        return 'Specific time';
      } else {
        return `${delayAmount} ${delayUnit} (queued)`;
      }
    }
    return 'Not configured';
  };

  return (
    <div
      className="bg-node-control-100 dark:bg-node-control-900/30 text-node-control-800 dark:text-node-control-200 border-2 border-node-control-500
        dark:border-node-control-600 rounded-md px-4 py-3 min-w-[200px] relative"
      onMouseEnter={() => setShowDeleteButton(true)}
      onMouseLeave={() => setShowDeleteButton(false)}
    >
      {/* Delete button */}
      {showDeleteButton && (
        <button
          onClick={handleDelete}
          className="absolute -right-2 -top-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors"
          title={translate('componentProps.workflow.node.delete', 'Delete node')}
        >
          <X size={14} />
        </button>
      )}

      {/* Input handle */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 dark:bg-node-control-500 border-2 border-node-control-700 dark:border-node-control-600"
      />

      <div className="flex items-center mb-2">
        {getTimerIcon()}
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.timer.label', 'Timer')}</div>
      </div>

      {/* Timer configuration display */}
      <div className="text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">{timerMode === 'delay' ? 'Delay:' : 'Schedule:'}</span>
          <span className="text-node-control-700 dark:text-node-control-300 font-mono bg-node-control-50 dark:bg-node-control-800/50 px-1.5 py-0.5 rounded">
            {getDisplayText()}
          </span>
        </div>

        {timerMode === 'schedule' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-node-control-600 dark:text-node-control-400">Priority:</span>
              <div className="flex items-center">
                <div className="flex">
                  {[...Array(10)].map((_, i) => (
                    <div
                      key={i}
                      className={`w-1.5 h-3 mx-0.5 rounded-sm ${
                        i < priority ? 'bg-node-control-500 dark:bg-node-control-400' : 'bg-node-control-200 dark:bg-node-control-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="ml-2 text-xs font-mono text-node-control-700 dark:text-node-control-300">{priority}/10</span>
              </div>
            </div>

            {configuration.maxRetries !== undefined && configuration.maxRetries !== 3 && (
              <div className="flex items-center justify-between">
                <span className="text-node-control-600 dark:text-node-control-400">Retries:</span>
                <span className="font-mono text-node-control-700 dark:text-node-control-300">{configuration.maxRetries}</span>
              </div>
            )}

            {configuration.timeoutMinutes !== undefined && configuration.timeoutMinutes !== 1440 && (
              <div className="flex items-center justify-between">
                <span className="text-node-control-600 dark:text-node-control-400">Timeout:</span>
                <span className="font-mono text-node-control-700 dark:text-node-control-300">
                  {configuration.timeoutMinutes >= 1440
                    ? `${Math.floor(configuration.timeoutMinutes / 1440)}d`
                    : configuration.timeoutMinutes >= 60
                      ? `${Math.floor(configuration.timeoutMinutes / 60)}h`
                      : `${configuration.timeoutMinutes}m`}
                </span>
              </div>
            )}
          </>
        )}

        <div className="text-node-control-600 dark:text-node-control-400 text-xs mt-2 pt-1 border-t border-node-control-200 dark:border-node-control-700">
          {timerMode === 'delay' ? 'Pauses workflow execution' : 'Queues job for later execution'}
        </div>

        {/* Output Variables */}
        <div className="text-xs mt-2 pt-1 border-t border-node-control-200 dark:border-node-control-700">
          <div className="text-node-control-600 dark:text-node-control-400 font-medium mb-1">Output Variables:</div>
          <div className="text-node-control-700 dark:text-node-control-300 font-mono">timerStatus: {timerMode === 'delay' ? '"complete"' : '"scheduled"'}</div>
        </div>
      </div>

      {/* Single output handle */}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-control-600 dark:bg-node-control-500 border-2 border-node-control-700 dark:border-node-control-600"
      />
    </div>
  );
};

export default memo(TimerNode);

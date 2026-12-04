import React, { memo, useState } from 'react';
import { Handle, Position, useReactFlow } from 'reactflow';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { RotateCcw, X, Hash, List, Clock, ArrowRightLeft, BarChart3 } from 'lucide-react';

const LoopNode = ({ data, isConnectable, id }) => {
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

  // Get configuration safely
  const config = data.configuration || {};
  const loopType = config.loopType || 'FOR_COUNT';
  const iterationVariable = config.iterationVariable || 'i';
  const maxIterations = config.maxIterations || 1000;
  const breakCondition = config.breakCondition || '';

  // Get loop-specific data
  const getLoopData = () => {
    switch (loopType) {
      case 'FOR_COUNT':
        return config.count || 1;
      case 'FOR_EACH':
        return config.arrayVariable || 'items';
      case 'WHILE':
      case 'UNTIL':
        return config.condition || 'true';
      case 'FOR_RANGE':
        const start = config.start || 0;
        const end = config.end || 10;
        const step = config.step || 1;
        return `${start}..${end} (${step})`;
      default:
        return 'Not configured';
    }
  };

  // Get appropriate icon based on loop type
  const getLoopTypeIcon = () => {
    switch (loopType) {
      case 'FOR_COUNT':
        return <Hash size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
      case 'FOR_EACH':
        return <List size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
      case 'WHILE':
        return <Clock size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
      case 'UNTIL':
        return <Clock size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
      case 'FOR_RANGE':
        return <BarChart3 size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
      default:
        return <RotateCcw size={16} className="mr-2 text-node-flow-700 dark:text-node-flow-300" />;
    }
  };

  // Get loop type display name
  const getLoopTypeDisplay = () => {
    switch (loopType) {
      case 'FOR_COUNT':
        return 'Count';
      case 'FOR_EACH':
        return 'Each';
      case 'WHILE':
        return 'While';
      case 'UNTIL':
        return 'Until';
      case 'FOR_RANGE':
        return 'Range';
      default:
        return loopType;
    }
  };

  return (
    <div
      className="bg-node-flow-100 dark:bg-node-flow-900/30 text-node-flow-800 dark:text-node-flow-200 border-2 border-node-flow-500 dark:border-node-flow-600
        rounded-md px-4 py-3 min-w-[220px] relative"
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
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
      />

      <div className="flex items-center mb-2">
        {getLoopTypeIcon()}
        <div className="font-semibold text-sm">{data.label || translate('componentProps.workflow.node.loop.label', 'Loop')}</div>
      </div>

      {/* Loop details */}
      <div className="text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">Type:</span>
          <span className="text-node-flow-700 dark:text-node-flow-300 font-mono bg-node-flow-50 dark:bg-node-flow-800/50 px-1.5 py-0.5 rounded">
            {getLoopTypeDisplay()}
          </span>
        </div>

        <div className="flex items-start">
          <span className="font-medium mr-1">Data:</span>
          <div className="text-xs text-node-flow-700 dark:text-node-flow-300 flex-1">
            {String(getLoopData()).length > 20 ? `${String(getLoopData()).substring(0, 20)}...` : String(getLoopData())}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-medium">Variable:</span>
          <span className="text-node-flow-700 dark:text-node-flow-300 font-mono bg-node-flow-50 dark:bg-node-flow-800/50 px-1.5 py-0.5 rounded">
            {iterationVariable}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="font-medium">Max:</span>
          <span className="text-node-flow-700 dark:text-node-flow-300 font-mono text-xs">{maxIterations}</span>
        </div>

        {breakCondition && (
          <div className="flex items-start">
            <span className="font-medium mr-1">Break:</span>
            <div className="text-xs text-node-flow-700 dark:text-node-flow-300 flex-1">
              {breakCondition.length > 15 ? `${breakCondition.substring(0, 15)}...` : breakCondition}
            </div>
          </div>
        )}

        <div className="text-node-flow-600 dark:text-node-flow-400 text-xs mt-2 pt-1 border-t border-node-flow-200 dark:border-node-flow-700">
          Repeats workflow steps
        </div>

        {/* Output Variables */}
        <div className="text-xs mt-2 pt-1 border-t border-node-flow-200 dark:border-node-flow-700">
          <div className="text-node-flow-600 dark:text-node-flow-400 font-medium mb-1">Output Variables:</div>
          <div className="text-node-flow-700 dark:text-node-flow-300 font-mono space-y-1">
            <div>loopIndex: number</div>
            <div>loopIteration: number</div>
            <div>loopCompleted: boolean</div>
            <div>totalIterations: number</div>
            {loopType === 'FOR_EACH' && <div>loopItem: any</div>}
            {loopType === 'FOR_RANGE' && <div>rangeValue: number</div>}
          </div>
        </div>
      </div>

      {/* Loop body handle (left side) */}
      <Handle
        type="source"
        position={Position.Left}
        id="loop-body"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
        style={{ top: '45%' }}
      />

      {/* Continue handle (bottom) */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="continue"
        isConnectable={isConnectable}
        className="w-3 h-3 bg-node-flow-600 dark:bg-node-flow-500 border-2 border-node-flow-700 dark:border-node-flow-600"
      />

      {/* Handle labels */}
      <div className="absolute -left-16 top-[45%] transform -translate-y-1/2 text-xs text-gray-600 dark:text-gray-400 font-medium">Loop Body</div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 text-xs text-gray-600 dark:text-gray-400 font-medium">Continue</div>
    </div>
  );
};

export default memo(LoopNode);

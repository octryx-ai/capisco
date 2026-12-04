import React from 'react';
import { useTranslation } from 'react-i18next';
import { EdgeLabelRenderer, getBezierPath } from 'reactflow';

/** Edge with a delete button on hover, for easier removal of connections. */
const CustomDeleteEdge = ({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style = {}, markerEnd, data }) => {
  const { t } = useTranslation();
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const onDeleteEdge = data?.onDeleteEdge;
  return (
    <>
      <path
        id={id}
        style={style}
        className="react-flow__edge-path hover:stroke-red-400 hover:stroke-2 transition-all duration-200"
        d={edgePath}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        <div
          style={{ position: 'absolute', transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`, pointerEvents: 'all' }}
          className="nodrag nopan"
        >
          <div className="group relative">
            <div className="w-8 h-8 absolute -top-4 -left-4 bg-transparent" />
            <button
              className="opacity-0 group-hover:opacity-100 bg-red-500 hover:bg-red-600 text-white rounded-full p-1.5 transition-all duration-200 border-2
                border-white transform group-hover:scale-110"
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                onDeleteEdge && onDeleteEdge(id);
              }}
              title={t('componentProps.workflow.editor.deleteConnection', { defaultValue: 'Delete connection' })}
            >
              ✕
            </button>
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};

export default CustomDeleteEdge;

import React from 'react';
import { calculateLineDiff } from '../../utils/lineDiff';

const DiffPane = ({ title, lines, highlightType, highlightClass }) => (
  <div className="border rounded overflow-hidden flex flex-col">
    <div className="bg-gray-100 dark:bg-gray-700 p-2 border-b text-xs font-medium">
      {title}
    </div>
    <div className="overflow-auto flex-1 bg-white dark:bg-gray-800">
      <div className="relative">
        {lines.map((line, idx) => (
          <div
            key={idx}
            className={`pl-2 font-mono text-xs whitespace-pre ${
              line.type === highlightType ? highlightClass : ''
            }`}
          >
            <span className="inline-block w-7 text-right text-gray-500 dark:text-gray-400 pr-2 select-none">
              {line.lineNumber}
            </span>
            {line.content}
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** The diff of two versions: the unified text diff, or both versions side by side with removed and added lines marked. */
const VersionDiffView = ({ diffViewMode, diffResult, sourceContent, targetContent, translate }) => {
  if (diffViewMode === 'unified') {
    return (
      <div className="border rounded overflow-auto bg-gray-50 dark:bg-gray-900 h-96">
        <pre className="p-3 text-xs font-mono whitespace-pre">{diffResult}</pre>
      </div>
    );
  }

  const { oldContent: sourceHighlighted, newContent: targetHighlighted } =
    calculateLineDiff(sourceContent, targetContent);

  return (
    <div className="grid grid-cols-2 gap-4 h-96">
      <DiffPane
        title={translate('componentProps.script.version.sourceVersion', 'Source Version')}
        lines={sourceHighlighted}
        highlightType="deletion"
        highlightClass="bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200"
      />
      <DiffPane
        title={translate('componentProps.script.version.targetVersion', 'Target Version')}
        lines={targetHighlighted}
        highlightType="addition"
        highlightClass="bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200"
      />
    </div>
  );
};

export default VersionDiffView;

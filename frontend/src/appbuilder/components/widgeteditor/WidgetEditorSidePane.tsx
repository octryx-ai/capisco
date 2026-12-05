import React from 'react';
import type { ContainerComponent } from '../../types';
import type { BuilderState } from '../chartbuilder/state';
import { typeInfo } from '../chartbuilder/state';
import { FieldsDisplayPane } from './display/DisplayPane';
import { SqlDisplayPane } from './display/SqlDisplayPane';
import { setType } from '../chartbuilder/actions';
import { suggestTypes } from './suggest/suggestTypes';
import type { TFunc } from '../../../utils/translateFunction';
import type { Mode } from './widgetEditChanges';
import type { useFieldsPreview } from './fields/useFieldsPreview';

type WidgetEditorSidePaneProps = {
  t: TFunc;
  component: ContainerComponent;
  isNew: boolean;
  mode: Mode;
  preview: ReturnType<typeof useFieldsPreview>;
  state: BuilderState;
  setState: React.Dispatch<React.SetStateAction<BuilderState>>;
  setTypePicked: (picked: boolean) => void;
  propsPatch: Record<string, string>;
  setPropsPatch: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  sqlColumns: string[];
  sqlProps: Record<string, any>;
  sqlWidget: string;
  suggestions: ReturnType<typeof suggestTypes>;
};

/** The display side of the widget editor: the widget type and its look, for the fields or the SQL mode. */
export function WidgetEditorSidePane({
  t,
  component,
  isNew,
  mode,
  preview,
  state,
  setState,
  setTypePicked,
  propsPatch,
  setPropsPatch,
  sqlColumns,
  sqlProps,
  sqlWidget,
  suggestions
}: WidgetEditorSidePaneProps) {
  return (
    <>
      <aside className="apb-we__side" aria-label={t('widgetEditor.display.title', { defaultValue: 'Display' })}>
        {mode === 'fields' ? (
          <FieldsDisplayPane
            state={state}
            fields={preview.fields}
            widgetType={isNew ? typeInfo(state.type).widget : component.type}
            setState={next => {
              if (next.type !== state.type) setTypePicked(true);
              setState(next);
            }}
            suggestions={
              isNew
                ? {
                    types: suggestions,
                    pick: type => {
                      setTypePicked(true);
                      setState(setType(state, type));
                    }
                  }
                : undefined
            }
          />
        ) : (
          <SqlDisplayPane
            widgetType={sqlWidget}
            props={sqlProps}
            setProps={patch => setPropsPatch({ ...propsPatch, ...patch })}
            columns={sqlColumns}
            title={state.title || ''}
            setTitle={title => setState({ ...state, title })}
          />
        )}
      </aside>
    </>
  );
}

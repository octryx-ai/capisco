import React from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Sparkles } from 'lucide-react';
import { EXAMPLE_PROMPTS, MAX_PROMPT_LENGTH } from './generateDashboardConstants';

interface GeneratePromptComposerProps {
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  prompt: string;
  proposing: boolean;
  hasProposal: boolean;
  onPromptChange: (value: string) => void;
  onPickExample: (example: string) => void;
  onPropose: () => void;
}

/** Description textarea with the Propose button, example prompts and a character counter. */
export const GeneratePromptComposer: React.FC<GeneratePromptComposerProps> = ({
  textareaRef,
  prompt,
  proposing,
  hasProposal,
  onPromptChange,
  onPickExample,
  onPropose,
}) => {
  const { t } = useTranslation();
  return (
    <div className="ab-gen-prompt-bar">
      <div className="ab-gen-prompt-row">
        <div className="ab-gen-textarea-wrap">
          <textarea
            ref={textareaRef}
            className="ab-gen-textarea"
            value={prompt}
            maxLength={MAX_PROMPT_LENGTH}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                onPropose();
              }
            }}
            placeholder={t('generate.promptPlaceholder', {
              defaultValue: 'e.g. Open tickets per day and top 10 customers by amount',
            })}
            aria-label={t('generate.promptLabel', { defaultValue: 'Dashboard description' })}
          />
        </div>
        <button
          type="button"
          className="ab-gen-btn ab-gen-btn-primary"
          disabled={proposing || !prompt.trim()}
          onClick={onPropose}
        >
          {proposing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          <span>
            {hasProposal
              ? t('generate.repropose', { defaultValue: 'Propose again' })
              : t('generate.propose', { defaultValue: 'Propose' })}
          </span>
        </button>
      </div>
      <div className="ab-gen-examples">
        <span>{t('generate.examplesLabel', { defaultValue: 'Examples:' })}</span>
        {EXAMPLE_PROMPTS.map((ex) => (
          <button
            key={ex}
            type="button"
            className="ab-gen-chip"
            onClick={() => onPickExample(ex)}
          >
            {ex}
          </button>
        ))}
        <span className="ab-gen-count">
          {prompt.length}/{MAX_PROMPT_LENGTH}
        </span>
      </div>
    </div>
  );
};

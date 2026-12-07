import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, AlertTriangle } from 'lucide-react';
import { CxField } from './CxDialog';
import { useConfirm } from '../../context/ConfirmContext';

/**
 * A field that must be unlocked before editing, for values other systems key by; the warning names
 * the consequence instead of asking "are you sure?", and the unlock lasts only while the form is open.
 * Props: label (wraps in Field when given), name (used in the warning, required without a label),
 * consequence (one sentence in the caller's words) and locked (false while creating a record).
 */
export const GuardedField = ({ label, name, hint, error, required, id,
                              consequence, locked = true, children }) => {
  /*
   * The keys are written out at each call rather than through a local helper.
   * A helper would be one more place where a key reaches i18next past every
   * static check - the seed test counts those - and it would hide these five
   * from the check that makes sure they have a row in both languages.
   */
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [open, setOpen] = useState(!locked);

  const unlock = async () => {
    const ok = await confirm({
      title: (name || label)
        ? t('guarded.title', {
            defaultValue: 'Release {{field}} for editing?', field: name || label
          })
        : t('guarded.titleUnnamed', { defaultValue: 'Release this field for editing?' }),
      message: [consequence, t('guarded.general', {
        defaultValue: 'Other systems key by this value. What was filed under the old one'
          + ' stays there and is not found again under the new one - no error is reported'
          + ' when that happens.'
      })].filter(Boolean).join('\n\n'),
      confirmText: t('guarded.confirm', { defaultValue: 'Release it' }),
      danger: true
    });
    if (ok) setOpen(true);
  };

  const generated = useId();
  const fieldId = id || (React.isValidElement(children) && children.props.id) || generated;
  const control = React.isValidElement(children)
    ? React.cloneElement(children, { id: fieldId, ...(open ? {} : { disabled: true }) })
    : children;

  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <CxField label={label} help={hint} error={error} required={required} htmlFor={fieldId}>
          {control}
        </CxField>
      ) : control}
      {open ? (
        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-200"
              style={{ fontSize: '11px' }}>
          <AlertTriangle size={12} aria-hidden="true" />
          {t('guarded.open', { defaultValue: 'Released - a change takes effect on save.' })}
        </span>
      ) : (
        <button type="button" onClick={unlock} className="btn-link gap-1">
          <Lock size={12} aria-hidden="true" />
          {t('guarded.locked', { defaultValue: 'Protected - release to edit' })}
        </button>
      )}
    </div>
  );
};

export default GuardedField;

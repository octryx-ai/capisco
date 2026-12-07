import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Save, X } from 'lucide-react';
import { CxButton } from '../../ui';
import { errorsOf } from './ontologyApi';
import type { OntologyApi } from './ontologyApi';
import type { GlobalAssignment } from './ontologyTypes';

interface GlobalAssignmentPanelProps {
  api: OntologyApi;
  onClose: () => void;
}

/** Chooses the workspaces that use the Global ontology; a workspace with its own ontology keeps using that one. */
export const GlobalAssignmentPanel: React.FC<GlobalAssignmentPanelProps> = ({ api, onClose }) => {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<GlobalAssignment | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const show = (value: GlobalAssignment) => {
    setCurrent(value);
    setChosen(value.workspaces.filter(w => w.assigned).map(w => w.id));
  };
  useEffect(() => {
    api.globalAssignment().then(show).catch(e => setMessage({ error: true, text: errorsOf(e, 'The assignment could not be loaded.')[0] }));
  }, [api]);

  const toggle = (id: number) => setChosen(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));
  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      show(await api.assignGlobal(chosen));
      setMessage({ error: false, text: t('ontology.global.saved', { defaultValue: 'Assignment saved.' }) });
    } catch (e) {
      setMessage({ error: true, text: errorsOf(e, t('ontology.global.failed', { defaultValue: 'The assignment could not be saved.' }))[0] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ont-card ont-assign" aria-label={t('ontology.global.title', { defaultValue: 'Workspaces using the Global ontology' })}>
      <div className="ont-assign__head">
        <h3 className="ont-card__title">{t('ontology.global.title', { defaultValue: 'Workspaces using the Global ontology' })}</h3>
        <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label={t('ontology.global.close', { defaultValue: 'Close' })}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <p className="ont-hint">
        {t('ontology.global.hint', { defaultValue: 'An assigned workspace without an ontology of its own shows the objects of the Global ontology.' })}
      </p>
      {current && (
        <div className="ont-assign__list">
          {current.workspaces.map(w => (
            <label key={w.id}>
              <input type="checkbox" checked={chosen.includes(w.id)} disabled={busy} onChange={() => toggle(w.id)} />
              {w.name}
              {w.ownOntology && <span className="ont-hint">{t('ontology.global.own', { defaultValue: '(uses its own ontology)' })}</span>}
            </label>
          ))}
        </div>
      )}
      <div>
        <CxButton size="sm" kind="primary" disabled={busy || !current} onClick={save}>
          <Save className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          {t('ontology.global.save', { defaultValue: 'Save assignment' })}
        </CxButton>
      </div>
      {message && <p className={message.error ? 'ont-errors' : 'ont-hint'} role="status">{message.text}</p>}
    </section>
  );
};

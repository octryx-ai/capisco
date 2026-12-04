import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { DialogShell } from '../../components/ui';
import type { AddTileDetail } from '../components/tiles/tileEvents';
import type { StartTab } from './events';
import { useStartAccess } from './events';
import { StartTabs } from './StartTabs';
import { TemplatesPane } from './templates/TemplatesPane';
import '../components/chartbuilder/chartBuilder.css';
import './starters.css';

interface Props {
  tab: Exclude<StartTab, 'tile'>;
  target?: AddTileDetail;
  page: boolean;
  datasets: Array<{ id: string | number; name: string }>;
  onTab: (tab: StartTab) => void;
  onClose: () => void;
}

/** Templates in one window, beside the tile editor ("Own tile") as tabs of "Add tile". */
export const StartersDialog: React.FC<Props> = ({ tab, target, page, datasets, onTab, onClose }) => {
  const { t } = useTranslation();
  const access = useStartAccess();
  const title = !page ? t('tiles.add.title', { defaultValue: 'New tile' })
    : t('starters.title.page', { defaultValue: 'New page from a template' });
  return (
    <DialogShell open onClose={onClose} width="min(1240px, 96vw)" labelledBy="apb-start-title">
      <div className="apb-cb apb-start">
        <header className="apb-start__top">
          <h2 id="apb-start-title" className="apb-cb__title">{title}</h2>
          <StartTabs current={tab} onPick={onTab} page={page} />
          <button type="button" className="apb-cb-iconbtn apb-start__close" onClick={onClose} aria-label={t('editor.close', { defaultValue: 'Close' })}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {!access.edit
          ? <p className="apb-start-denied" role="alert">{t('starters.denied', { defaultValue: 'Templates are for people who may edit this page.' })}</p>
          : <TemplatesPane page={page} target={target} datasets={datasets} onDone={onClose} onCancel={onClose} />}
      </div>
    </DialogShell>
  );
};

export default StartersDialog;

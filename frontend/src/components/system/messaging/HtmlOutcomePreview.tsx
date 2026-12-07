import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import './htmlOutcomePreview.css';

const previewHead = `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">`;

export function HtmlOutcomePreview({ html }: { html: string }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(false);
  const label = t('messaging.htmlPreview', { defaultValue: 'HTML preview' });

  return (
    <div className="msg-html-preview">
      <div className="msg-html-preview__controls" role="group" aria-label={label}>
        <button type="button" className={phone ? 'cx-btn cx-btn--sm' : 'cx-btn cx-btn--sm cx-btn--primary'}
                aria-pressed={!phone} onClick={() => setPhone(false)}>
          {t('messaging.previewDesktop', { defaultValue: 'Desktop' })}
        </button>
        <button type="button" className={phone ? 'cx-btn cx-btn--sm cx-btn--primary' : 'cx-btn cx-btn--sm'}
                aria-pressed={phone} onClick={() => setPhone(true)}>
          {t('messaging.previewPhone', { defaultValue: 'Phone' })}
        </button>
      </div>
      <iframe title={label} sandbox="" referrerPolicy="no-referrer" srcDoc={previewHead + html}
              className={phone ? 'msg-html-preview__frame msg-html-preview__frame--phone' : 'msg-html-preview__frame'} />
    </div>
  );
}

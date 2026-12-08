import React from 'react';
import { ExternalLink, Globe, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { PropField, PropRow, PropSection, PropTitleSlot, ToggleField } from '../../components/props';

/** Properties of the frame widget: URL template and its placeholders, how it opens, sandbox. */
export const IframeProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const update = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...props, [key]: value } });
  const text = (key: string, label: string, placeholder?: string, mono = false) => (
    <PropField label={label}>
      <input
        type="text"
        value={(props[key] as string) || ''}
        placeholder={placeholder}
        className={mono ? 'apb-prop-mono' : undefined}
        onChange={event => update(key, event.target.value)}
      />
    </PropField>
  );
  const mode = (props.mode as string) || 'inline';
  const modeLabel: Record<string, string> = {
    inline: t('props.iframe.modeInline', { defaultValue: 'Embedded (iframe)' }),
    button: t('props.iframe.modeButton', { defaultValue: 'Button only (new tab/window)' }),
    both: t('props.iframe.modeBoth', { defaultValue: 'Embedded plus button' })
  };
  const sandbox = props.sandbox !== 'false';
  let host = '';
  try {
    host = props.url ? new URL(String(props.url).replace(/\$\{[^}]*\}/g, 'x')).host : '';
  } catch {
    host = '';
  }

  return (
    <>
      <PropSection
        id="iframe.source"
        defaultOpen
        icon={<Globe />}
        title={t('props.iframe.sectionSource', { defaultValue: 'Address' })}
        summary={[host || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' }), props.listenTo].filter(Boolean).join(' · ')}
      >
        <PropTitleSlot />
        <PropField
          label={t('props.iframe.urlTemplate', { defaultValue: 'URL template' })}
          hint={t('props.iframe.urlHint', {
            defaultValue:
              'Placeholders: {{field}} from the selected row, {{param}} from the URL of the page, {{filter}}, {{input}} from input widgets. As long as a value is missing nothing is loaded.',
            field: '${field}',
            param: '${param.x}',
            filter: '${filter.x}',
            input: '${input.x}'
          })}
        >
          <textarea
            className="apb-prop-code"
            rows={3}
            value={(props.url as string) || ''}
            placeholder={'https://service/orders?id=${order_id}&customer=${customer_id}'}
            onChange={event => update('url', event.target.value)}
          />
        </PropField>
        {text('listenTo', t('props.iframe.dataSource', { defaultValue: 'Data source for the placeholders' }), 'capiscoSelectedRow')}
        <ToggleField
          label={t('props.iframe.requireSelection', { defaultValue: 'Load only once a row is selected' })}
          checked={props.requireSelection === 'true'}
          onChange={checked => update('requireSelection', checked ? 'true' : 'false')}
        />
      </PropSection>
      <PropSection
        id="iframe.display"
        icon={<ExternalLink />}
        title={t('props.iframe.sectionDisplay', { defaultValue: 'Display' })}
        summary={[modeLabel[mode] || mode, mode !== 'button' ? props.height : ''].filter(Boolean).join(' · ')}
      >
        <PropField label={t('props.iframe.mode', { defaultValue: 'Mode' })}>
          <select value={mode} onChange={event => update('mode', event.target.value)}>
            {Object.entries(modeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </PropField>
        {mode !== 'button' && (
          <PropField label={t('props.iframe.fill', { defaultValue: 'Size of the frame' })}>
            <select value={(props.fill as string) || ''} onChange={event => update('fill', event.target.value)}>
              <option value="">{t('props.iframe.fillFixed', { defaultValue: 'Fixed height' })}</option>
              <option value="window">{t('props.iframe.fillWindow', { defaultValue: 'Fill the window below' })}</option>
            </select>
          </PropField>
        )}
        {mode !== 'button' && props.fill !== 'window' &&
          text(
            'height',
            t('props.iframe.frameHeight', { defaultValue: 'Height of the frame' }),
            t('props.iframe.frameHeightPlaceholder', { defaultValue: '100% or e.g. 600px' })
          )}
        {mode !== 'button' && (
          <PropField label={t('props.iframe.showHint', { defaultValue: 'Hint "forbids embedding"' })}>
            <select value={props.showHint === 'false' ? 'false' : 'true'} onChange={event => update('showHint', event.target.value)}>
              <option value="true">{t('props.iframe.showHintOn', { defaultValue: 'Show' })}</option>
              <option value="false">{t('props.iframe.showHintOff', { defaultValue: 'Hide (the app allows embedding)' })}</option>
            </select>
          </PropField>
        )}
        {mode !== 'inline' && (
          <>
            <PropField label={t('props.iframe.openIn', { defaultValue: 'Open in' })}>
              <select value={(props.openTarget as string) || 'tab'} onChange={event => update('openTarget', event.target.value)}>
                <option value="tab">{t('props.iframe.openTab', { defaultValue: 'New tab' })}</option>
                <option value="window">{t('props.iframe.openWindow', { defaultValue: 'New window (fixed size)' })}</option>
              </select>
            </PropField>
            {text(
              'buttonLabel',
              t('props.iframe.buttonLabel', { defaultValue: 'Caption of the button' }),
              t('props.iframe.buttonLabelPlaceholder', { defaultValue: 'Open the external application' })
            )}
            {props.openTarget === 'window' && (
              <PropRow>
                <PropField label={t('props.iframe.windowWidth', { defaultValue: 'Window width' })} unit="px">
                  <input
                    type="number"
                    value={(props.windowWidth as string) || ''}
                    placeholder="1200"
                    onChange={event => update('windowWidth', event.target.value)}
                  />
                </PropField>
                <PropField label={t('props.iframe.windowHeight', { defaultValue: 'Window height' })} unit="px">
                  <input
                    type="number"
                    value={(props.windowHeight as string) || ''}
                    placeholder="800"
                    onChange={event => update('windowHeight', event.target.value)}
                  />
                </PropField>
              </PropRow>
            )}
            {text(
              'windowName',
              t('props.iframe.windowName', { defaultValue: 'Window name (optional, same name = same window)' }),
              t('props.iframe.windowNamePlaceholder', { defaultValue: 'e.g. otherapp' })
            )}
          </>
        )}
        <p className="apb-prop-note">
          {t('props.iframe.embedHint', {
            defaultValue:
              'Embedding only works when the target application allows it. If it sends {{header}} or a {{directive}} rule the frame stays empty; then "button only" is the right mode.',
            header: 'X-Frame-Options: DENY',
            directive: 'frame-ancestors'
          })}
        </p>
      </PropSection>
      <PropSection
        id="iframe.sandbox"
        icon={<Shield />}
        title={t('props.iframe.sectionSandbox', { defaultValue: 'Sandbox' })}
        summary={
          sandbox
            ? props.sandboxFlags || t('props.iframe.summarySandboxOn', { defaultValue: 'active' })
            : t('props.iframe.summarySandboxOff', { defaultValue: 'off' })
        }
      >
        <ToggleField
          label={t('props.iframe.sandbox', { defaultValue: 'Sandbox active (recommended)' })}
          checked={sandbox}
          onChange={checked => update('sandbox', checked ? 'true' : 'false')}
        />
        {sandbox && (
          <PropField
            label={t('props.iframe.sandboxFlags', { defaultValue: 'Sandbox rights' })}
            hint={t('props.iframe.sandboxHint', {
              defaultValue:
                'Only as many rights as needed. Without {{flag}} the embedded application cannot use its own cookies or sessions - many applications need it for sign-in to work.',
              flag: 'allow-same-origin'
            })}
          >
            <input
              type="text"
              className="apb-prop-mono"
              value={(props.sandboxFlags as string) || ''}
              placeholder="allow-scripts allow-forms allow-popups allow-same-origin"
              onChange={event => update('sandboxFlags', event.target.value)}
            />
          </PropField>
        )}
      </PropSection>
    </>
  );
};

export default IframeProperties;

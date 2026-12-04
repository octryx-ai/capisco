import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image as ImageIcon, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { bindingField, joinSet } from '../../components/props/fields/specs/analyticsB';

const on = (value: unknown) => value === true || value === 'true';

/** An image from a URL (with placeholders), its fallbacks and how it fits the tile. */
export const ImageProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const fits = [
    { value: 'contain', label: t('props.image.fitContain', { defaultValue: 'contain (fully visible)' }) },
    { value: 'cover', label: t('props.image.fitCover', { defaultValue: 'cover (fills the area)' }) },
    { value: 'fill', label: t('props.image.fitFill', { defaultValue: 'fill (distorted)' }) },
    { value: 'none', label: t('props.image.fitNone', { defaultValue: 'none (original size)' }) },
    { value: 'scale-down', label: t('props.image.fitScaleDown', { defaultValue: 'scale-down (shrinks only)' }) }
  ];

  const content: FieldItem[] = [
    bindingField(set, 'url', t('props.image.url', { defaultValue: 'Image URL (with ${field}/${param.x} placeholders)' }), {
      multiline: true,
      rows: 2,
      code: true,
      placeholder: 'https://host/img/${product_id}.png'
    }),
    bindingField(set, 'alt', t('props.image.alt', { defaultValue: 'Alternative text ("t:key" for i18n)' })),
    bindingField(set, 'fallbackUrl', t('props.image.fallbackUrl', { defaultValue: 'Fallback URL on a load error (optional)' })),
    bindingField(set, 'fallbackText', t('props.image.fallbackText', { defaultValue: 'Fallback text' }), {
      placeholder: t('props.image.fallbackTextPlaceholder', { defaultValue: 'Image not available' })
    })
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { kind: 'select', key: 'fit', label: t('props.image.fit', { defaultValue: 'Fit' }), fallback: 'contain', options: fits },
        { key: 'radius', label: t('props.common.radius', { defaultValue: 'Radius' }), placeholder: '4px' }
      ]
    },
    {
      kind: 'color',
      key: 'backgroundColor',
      label: t('props.common.backgroundColorOptional', { defaultValue: 'Background colour (optional)' }),
      fallback: '#f9fafb',
      resettable: true
    },
    {
      kind: 'toggle',
      key: 'hideWhenEmpty',
      label: t('props.image.hideWhenEmpty', { defaultValue: 'Hide when there is no image' }),
      boolean: true,
      checked: on
    },
    { kind: 'toggle', key: 'showOriginal', label: t('props.image.showOriginal', { defaultValue: 'Offer "view original size"' }), boolean: true, checked: on }
  ];

  return (
    <>
      <DataSourceSection
        id="image.data"
        {...card}
        datasets={datasets}
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseSelection', { defaultValue: '-- none (use the selection) --' }),
          pageQuery: t('props.common.pageQueryAsContext', { defaultValue: 'Page query as data context (optional)' }),
          pageQueryHint: t('props.common.firstRowSuppliesPlaceholders', { defaultValue: 'The first row supplies the values for the placeholders.' }),
          sql: t('props.common.sqlQueryFallbackFirstRow', { defaultValue: 'SQL query (fallback, first row)' }),
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      />
      <SpecSection
        id="image.fields"
        defaultOpen
        titleSlot
        icon={<ImageIcon />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        items={content}
        {...card}
        summary={p => p.url || ''}
      />
      <SpecSection
        id="image.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p =>
          joinSet(
            fits.find(f => f.value === (p.fit || 'contain'))?.label.split(' ')[0],
            p.radius,
            on(p.hideWhenEmpty) ? t('props.image.summaryHidesEmpty', { defaultValue: 'hidden when empty' }) : ''
          )
        }
      />
    </>
  );
};

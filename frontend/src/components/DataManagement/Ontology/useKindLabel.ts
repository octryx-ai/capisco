import { useTranslation } from 'react-i18next';
import type { PropertyKind } from './ontologyTypes';

/** The translated name of a property kind; literal keys so the seed check can follow each. */
export const useKindLabel = () => {
  const { t } = useTranslation();
  return (kind: PropertyKind): string => {
    switch (kind) {
      case 'TIME':
        return t('ontology.kind.time', { defaultValue: 'Time' });
      case 'AMOUNT':
        return t('ontology.kind.amount', { defaultValue: 'Amount' });
      case 'STATUS':
        return t('ontology.kind.status', { defaultValue: 'Status' });
      case 'COUNTRY':
        return t('ontology.kind.country', { defaultValue: 'Country' });
      case 'KEY':
        return t('ontology.kind.key', { defaultValue: 'Key' });
      default:
        return t('ontology.kind.text', { defaultValue: 'Text' });
    }
  };
};

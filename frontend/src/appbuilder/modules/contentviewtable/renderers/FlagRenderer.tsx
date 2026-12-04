import React from 'react';
import { CountryValue } from '../../../components/country/CountryValue';

interface FlagRendererProps {
  value: string;
}

/** Country cell: flag, name and code (CountryValue); the raw value when it is no country code. */
export const FlagRenderer: React.FC<FlagRendererProps> = ({ value }) => <CountryValue value={value} />;

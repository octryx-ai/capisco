import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { CountryValue } from '../../../../components/country/CountryValue';

/** Country column: flag, name and code (CountryValue); the raw value when it is no country code. */
export const FlagRenderer: React.FC<ICellRendererParams> = ({ value }) => <CountryValue value={value} />;

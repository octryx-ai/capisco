import {createContext} from 'react';
/** Resolved viewer identity, including friendly routes; never inferred from global selection state. */
export const PageIdentityContext=createContext<number|null>(null);

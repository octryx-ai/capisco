import {createContext,useContext} from 'react';
/** Separate from components so provider hot reload preserves the shared context identity. */
export const AssistantState=createContext<any>(null);
export const useAssistant=()=>useContext(AssistantState);

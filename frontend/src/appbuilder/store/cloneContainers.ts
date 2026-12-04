import { Container } from '../types';

export const cloneContainers = (containers: Container[]): Container[] =>
  JSON.parse(JSON.stringify(containers)) as Container[];

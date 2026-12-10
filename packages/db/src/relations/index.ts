import { authRelations } from './auth';
import { clinicalRelations } from './clinical';

export const relations = { ...authRelations, ...clinicalRelations };

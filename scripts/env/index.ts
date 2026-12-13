import { parseGroups, validate } from './validate.ts';

validate(parseGroups(process.argv.slice(2)));

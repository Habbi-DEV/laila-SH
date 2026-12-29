import { writeFileSync } from 'node:fs';
import { headersFile } from './adapter.js';

writeFileSync('dist/_headers', headersFile());

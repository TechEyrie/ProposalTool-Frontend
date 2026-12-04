/**
 * Writes the pristine Saqrih template document to backend/.tmp so the restore
 * script can push it back into the database without duplicating the builder.
 *   ../backend/node_modules/.bin/tsx scripts/dump-saqrih.mts
 */
import fs from 'node:fs';
import { buildTemplate } from '../lib/document/templates';

const doc = buildTemplate('saqrih', { title: 'V2 3D PRINTING', client: 'V2 3D PRINTING' });

fs.mkdirSync('../backend/.tmp', { recursive: true });
fs.writeFileSync('../backend/.tmp/saqrih-doc.json', JSON.stringify(doc, null, 2));

const pages = doc.blocks.filter((block) => block.type === 'pagebreak').length + 1;
console.log(`wrote saqrih template · ${pages} pages · ${doc.blocks.length} blocks`);

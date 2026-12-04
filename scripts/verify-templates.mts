/**
 * Validates every built-in template against the backend's Zod document schema,
 * so an invalid block can never ship. Also validates a previously imported PDF
 * if `.tmp/imported.json` exists.
 *   ../backend/node_modules/.bin/tsx scripts/verify-templates.mts
 */
import fs from 'node:fs';
import { docSchema } from '../../backend/src/document/schema';
import { TEMPLATES, buildTemplate, templatePageCount } from '../lib/document/templates';

const failures: string[] = [];
const accents = new Map<string, string>();

/** The page counts the picker and the docs promise. */
const EXPECTED_PAGES: Partial<Record<string, number>> = { saqrih: 14, blank: 1, sow: 3, estimate: 2 };

for (const template of TEMPLATES) {
  const doc = buildTemplate(template.id, { title: 'Sample proposal', client: 'Sample client' });
  const parsed = docSchema.safeParse(doc);

  if (!parsed.success) {
    failures.push(`${template.id}: ${JSON.stringify(parsed.error.flatten().fieldErrors).slice(0, 400)}`);
    console.log(`${template.id.padEnd(9)} INVALID`);
    continue;
  }

  const ids = new Set(doc.blocks.map((block) => block.id));
  if (ids.size !== doc.blocks.length) failures.push(`${template.id}: duplicate block ids`);

  if (doc.blocks[0]?.type !== 'cover') failures.push(`${template.id}: does not start with a cover`);

  // Two templates in the same accent make the gallery look like one document.
  const previous = accents.get(doc.theme.accent);
  if (previous) failures.push(`${template.id}: shares accent ${doc.theme.accent} with ${previous}`);
  accents.set(doc.theme.accent, template.id);

  const logo = doc.blocks[0]?.type === 'cover' ? doc.blocks[0].logo : undefined;
  if (!logo) failures.push(`${template.id}: no logo on the cover`);
  else if (!fs.existsSync(`public${logo}`)) failures.push(`${template.id}: logo asset missing (${logo})`);

  const expected = EXPECTED_PAGES[template.id];
  if (expected && templatePageCount(doc) !== expected) {
    failures.push(`${template.id}: ${templatePageCount(doc)} pages, expected ${expected}`);
  }

  // A noir page break with no tone paints a black page.
  if (doc.theme.preset === 'noir') {
    const untoned = doc.blocks.filter((block) => block.type === 'pagebreak' && !block.tone);
    if (untoned.length > 0) failures.push(`${template.id}: ${untoned.length} noir page break(s) without a tone`);
  }

  const types = doc.blocks.reduce<Record<string, number>>((acc, block) => {
    acc[block.type] = (acc[block.type] ?? 0) + 1;
    return acc;
  }, {});

  console.log(
    `${template.id.padEnd(9)} valid · ${templatePageCount(doc)} pages · ${doc.blocks.length} blocks · ${doc.theme.preset}/${doc.theme.accent} ${JSON.stringify(types)}`,
  );
}

const importedPath = '../backend/.tmp/imported.json';
if (fs.existsSync(importedPath)) {
  const imported = JSON.parse(fs.readFileSync(importedPath, 'utf8'));
  const parsed = docSchema.safeParse(imported);
  if (!parsed.success) {
    failures.push(`imported: ${JSON.stringify(parsed.error.flatten().fieldErrors).slice(0, 600)}`);
    console.log('imported  INVALID');
  } else {
    console.log(`imported  valid · ${imported.blocks.length} blocks`);
  }
}

console.log('\nfailures:', failures.length ? failures : 'none');
process.exitCode = failures.length ? 1 : 0;

import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('../../frontend/node_modules/sharp');

const file = process.argv[2];
const buf = fs.readFileSync(file);
const raw = buf.toString('latin1');

// Find every image XObject dictionary and its stream, inflate it and write a PNG.
const dictRe = /<<([^]*?\/Subtype\s*\/Image[^]*?)>>\s*stream\r?\n/g;
let match;
let index = 0;

while ((match = dictRe.exec(raw)) !== null) {
  const dict = match[1];
  const width = Number(/\/Width\s+(\d+)/.exec(dict)?.[1]);
  const height = Number(/\/Height\s+(\d+)/.exec(dict)?.[1]);
  const bpc = Number(/\/BitsPerComponent\s+(\d+)/.exec(dict)?.[1] ?? 8);
  const filter = /\/Filter\s*\/(\w+)/.exec(dict)?.[1] ?? 'none';
  const space = /\/ColorSpace\s*\/(\w+)/.exec(dict)?.[1] ?? 'DeviceRGB';
  const start = match.index + match[0].length;
  const end = raw.indexOf('endstream', start);
  const stream = buf.subarray(start, end);
  console.log(`#${index}`, { width, height, bpc, filter, space, bytes: stream.length });

  if (filter === 'FlateDecode' && bpc === 8) {
    try {
      const pixels = zlib.inflateSync(stream);
      const channels = space === 'DeviceRGB' ? 3 : space === 'DeviceGray' ? 1 : 4;
      const expected = width * height * channels;
      if (pixels.length >= expected) {
        await sharp(pixels.subarray(0, expected), { raw: { width, height, channels } })
          .png()
          .toFile(`public/doc/embedded-${index}.png`);
        console.log('  wrote embedded-' + index + '.png');
      } else {
        console.log('  unexpected pixel length', pixels.length, 'expected', expected);
      }
    } catch (err) {
      console.log('  inflate failed', err.message);
    }
  }
  index += 1;
}

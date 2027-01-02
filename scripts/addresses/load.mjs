#!/usr/bin/env node
// Loads Statistics Canada's open address file into app.ca_address (0255), the municipalities of app.service_area only. All in one step: the old rows are
// served until the new ones stand, and a file that gives too few rows changes nothing. Runs with the owner's connection (docs/runbooks/addresses.md).
//
//   DATABASE_URL=... node --experimental-strip-types scripts/addresses/load.mjs ODA_ON_v1.csv [--max-rows 3000000] [--min-rows 1000]
import fs from 'node:fs';
import readline from 'node:readline';
import postgres from 'postgres';
import { COPY_COLUMNS, copyLine, csvLine, headerIndex, odaRow, servedBy } from '../../src/features/addresses/oda.ts';

const file = process.argv[2], url = process.env.DATABASE_URL;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const MAX = arg('--max-rows', 3_000_000), MIN = arg('--min-rows', 1000);
if (!file || !url) { console.error('usage: DATABASE_URL=... load.mjs <file.csv>'); process.exit(2); }
// a missing file is refused here: read later, it would leave the copy open and wait for ever
if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { console.error(`there is no file ${file}: nothing was changed`); process.exit(2); }

const sql = postgres(url, { max: 1, onnotice: () => {}, connection: { statement_timeout: 0, application_name: 'addresses import' } });
try {
  const names = (await sql`select array_agg(n) as n from (select name as n from app.service_area where active union select unnest(also_known) from app.service_area where active) x`)[0].n ?? [];
  const served = servedBy(names);
  let kept = 0, left = 0;
  const old = await sql.begin(async (tx) => {
    const mark = Number((await tx`select coalesce(max(id), 0) as m from app.ca_address`)[0].m);
    const out = await tx.unsafe(`copy app.ca_address (${COPY_COLUMNS}) from stdin with (format csv)`).writable();
    let failed = null; out.on('error', (e) => { failed = e; });
    let header = null;
    for await (const line of readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity })) {
      if (failed) throw failed;
      if (!line) continue;
      const f = csvLine(line);
      if (!header) { header = headerIndex(f); if (header.street_no === undefined) throw new Error('this is not the address file: it has no street_no column'); continue; }
      const town = served(f, header), r = town ? odaRow(f, header, town) : null;
      if (!r) { left++; continue; }
      if (++kept > MAX) throw new Error(`more than ${MAX} addresses: nothing was changed. Raise --max-rows if the disk has room.`);
      if (!out.write(copyLine(r))) await new Promise((res, rej) => { out.once('drain', res); out.once('error', rej); });
    }
    await new Promise((res, rej) => { out.once('finish', res); out.once('error', rej); out.end(); });
    if (kept < MIN) throw new Error(`only ${kept} addresses in our area: nothing was changed. Is it the Ontario file?`);
    const n = (await tx`delete from app.ca_address where id <= ${mark}`).count;
    await tx`insert into app.audit_log (actor, action, subject, detail) values ('server', 'addresses.load', 'app.ca_address', ${sql.json({ kept, left_out: left, replaced: n })})`;
    return n;
  });
  await sql`analyze app.ca_address`;
  console.log(`${kept} addresses loaded, ${left} outside our area or without a number left out, ${old} older ones replaced`);
} finally { await sql.end(); }

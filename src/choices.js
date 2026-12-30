#!/usr/bin/env node
// Nik's choices, shared by every chat that works on this repo (the cloud chat and
// the office chat on his computer), so no job is done twice.
//
//   node src/choices.js check [<run-id>]
//        get the latest choices from GitHub and show what is already decided
//   node src/choices.js claim <run-id> --by cloud|office [--tam 2,3|none] [--compare 4|none] [--desktop 0,2|none]
//        save Nik's answer to GitHub BEFORE any work starts. Numbers are the "index"
//        shown by check. Give only the kinds he answered; indexes left out of a kind are "no".
//
// Exit codes: 0 = ok; 3 = already chosen in another chat, do NOT do the work;
//             4 = GitHub could not be reached or updated, do NOT start the work yet.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RUNS = path.join(ROOT, 'data', 'runs');
const BRANCH = 'claude/cool-cerf-dsfp4z';
const KINDS = { tam: ['tax_a_minute', 'tax-a-minute.json'], compare: ['comparison', 'comparisons.json'], desktop: ['desktop', 'desktop.json'] };

const read = (run, f, none) => { const p = path.join(RUNS, run, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : none; };
const git = (...a) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', timeout: 60000 });
const stop = (code, msg) => { console.error(msg); process.exit(code); };

// What is decided for each update: the shared choice, or the record written when the work was finished.
function status(run) {
  const ups = read(run, 'updates.json', null);
  if (!ups) return null;
  const saved = read(run, 'choices.json', []);
  return ups.map((u, index) => {
    const row = { index, title: u.title };
    for (const [name, file] of Object.values(KINDS)) {
      const c = saved.find((x) => x.index === index && x.kind === name);
      const done = read(run, file, []).filter((x) => x.title === u.title || (x.index === index && !ups.some((o) => o.title === x.title)));
      const d = done.find((x) => x.decision !== 'skipped') || done[0];
      if (d) row[name] = { answer: d.decision === 'skipped' ? 'no' : 'yes', state: d.decision, by: c && c.by, at: c && c.at };
      else if (c) row[name] = { answer: c.answer, state: c.answer === 'yes' ? 'chosen, work under way' : 'skipped', by: c.by, at: c.at };
      else row[name] = null;
    }
    return row;
  });
}
module.exports = { status };

function pull() {
  const r = git('pull', '--ff-only', 'origin', BRANCH);
  if (r.status !== 0) stop(4, `Could not get the latest choices from GitHub: ${(r.stderr || String(r.error || '')).trim().slice(0, 300)}`);
}

function claim(run, args) {
  const by = args[args.indexOf('--by') + 1];
  if (!args.includes('--by') || !['cloud', 'office'].includes(by)) stop(2, 'Say which chat: --by cloud or --by office');
  const n = read(run, 'updates.json', []).length;
  const wanted = {};
  for (const k of Object.keys(KINDS)) {
    const i = args.indexOf(`--${k}`);
    if (i < 0) continue;
    const v = args[i + 1] || '';
    if (v !== 'none' && !/^\d+(,\d+)*$/.test(v)) stop(2, `--${k} needs indexes such as 2,3 or none`);
    wanted[k] = v === 'none' ? [] : v.split(',').map(Number);
    if (wanted[k].some((x) => x >= n)) stop(2, `--${k}: this check has indexes 0 to ${n - 1}`);
  }
  if (!Object.keys(wanted).length) stop(2, 'Nothing to save: give --tam, --compare or --desktop');

  for (let attempt = 0; attempt < 4; attempt++) {
    pull();
    const now = status(run);
    const clash = [];
    for (const [k, list] of Object.entries(wanted)) for (const i of list) {
      const c = now[i][KINDS[k][0]];
      if (c && c.answer === 'yes') clash.push(`  ${KINDS[k][0]}, index ${i} "${now[i].title.slice(0, 80)}": ${c.state}${c.by ? `, chosen in the ${c.by} chat at ${c.at}` : ''}`);
    }
    if (clash.length) stop(3, `ALREADY CHOSEN. Do not do this work again. Nothing was saved. Tell Nik, and claim only what is left:\n${clash.join('\n')}`);

    const file = path.join(RUNS, run, 'choices.json');
    const saved = read(run, 'choices.json', []);
    const at = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 16).replace('T', ' ');
    for (const [k, list] of Object.entries(wanted)) for (let i = 0; i < n; i++) {
      const kind = KINDS[k][0];
      const answer = list.includes(i) ? 'yes' : 'no';
      if (now[i][kind] && answer === 'no') continue; // an earlier answer stands
      const old = saved.findIndex((x) => x.index === i && x.kind === kind);
      if (old >= 0) saved.splice(old, 1);
      saved.push({ index: i, title: now[i].title, kind, answer, by, at });
    }
    const text = JSON.stringify(saved, null, 2) + '\n';
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return console.log('Already saved.');
    fs.writeFileSync(file, text);
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    git('add', '--', rel);
    const c = git('commit', '-m', `Choices for check run ${run} (${by} chat)`, '--', rel);
    if (c.status !== 0) stop(4, `Could not save the choices: ${(c.stderr || c.stdout).trim().slice(0, 300)}`);
    const p = git('push', 'origin', `HEAD:${BRANCH}`);
    if (p.status === 0) return console.log(`Saved and shared. The work chosen here can start (${by} chat).`);
    git('reset', '--keep', 'HEAD~1'); // take back only the commit made above, then look again
    if (attempt === 3) stop(4, `Could not share the choices on GitHub: ${p.stderr.trim().slice(0, 300)}`);
    spawnSync(process.execPath, ['-e', `setTimeout(()=>{}, ${2000 * 2 ** attempt})`]);
  }
}

if (require.main === module) {
  const [cmd, a, ...rest] = process.argv.slice(2);
  if (cmd !== 'check' && cmd !== 'claim') stop(2, 'Use: check [<run-id>] | claim <run-id> --by cloud|office [--tam ..] [--compare ..] [--desktop ..]');
  pull();
  const run = a || fs.readFileSync(path.join(RUNS, 'LATEST'), 'utf8').trim();
  if (!/^\d{4}-\d{2}-\d{2}_\d{4}$/.test(run) || !status(run)) stop(2, `No finished check called ${run}`);
  if (cmd === 'claim') claim(run, rest);
  else console.log(JSON.stringify({ run, note: 'null = not decided yet, ask Nik. Anything else is decided: do not ask or do it again.', updates: status(run) }, null, 1));
}

#!/usr/bin/env node
// Nik's choices, shared by every chat that works on this repo (the cloud chat and
// the office chat on his computer), so no job is done twice.
//
//   node src/choices.js check [<run-id>]
//        get the latest choices from GitHub and show what is already decided
//   node src/choices.js pull
//        only get up to date with GitHub (use it when a plain "git pull" is blocked by a check's record files)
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
// The only files pull() may move out of the way, and only inside data/runs/<run-id>/
const RECORD = /^data\/runs\/\d{4}-\d{2}-\d{2}_\d{4}\/(tracker|tax-a-minute|comparisons|desktop|choices)\.json$/;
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

// Get the latest from GitHub, fast-forward only. If uncommitted record files are in the way
// (both chats write them), they are moved to .git/set-aside/ first. Nothing is ever deleted.
function pull() {
  const why = (r) => (r.stderr || r.stdout || String(r.error || '')).trim().slice(0, 600);
  const run = (...a) => { const r = git(...a); if (r.status !== 0) throw new Error(why(r)); return r.stdout; };
  const f = git('fetch', 'origin', BRANCH);
  if (f.status !== 0) stop(4, `Could not get the latest choices from GitHub: ${why(f)}`);
  const target = run('rev-parse', 'FETCH_HEAD').trim();
  const first = git('-c', 'advice.diverging=false', 'merge', '--ff-only', target);
  if (first.status === 0) return;
  const blocked = (msg) => stop(4, `Could not get up to date with GitHub, and nothing was changed here: ${msg}`);

  if (git('merge-base', '--is-ancestor', 'HEAD', target).status !== 0) blocked(why(first)); // commits here that GitHub does not have
  const incoming = new Set(run('diff', '--name-only', '--no-renames', '-z', 'HEAD', target).split('\0').filter(Boolean));
  const inWay = run('status', '--porcelain', '-z', '-uall', '--no-renames').split('\0').filter(Boolean)
    .map((l) => ({ code: l.slice(0, 2), file: l.slice(3) })).filter((x) => incoming.has(x.file));
  // untracked; changed; changed and staged; new and staged. Anything else needs a person.
  const other = inWay.filter((x) => !RECORD.test(x.file) || !['??', ' M', 'M ', 'A '].includes(x.code));
  if (!inWay.length) blocked(why(first));
  if (other.length) blocked(`these files have changes that are not saved to GitHub. Do not delete them, tell the user:\n${other.map((x) => `  ${x.file}`).join('\n')}`);

  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const aside = path.join(run('rev-parse', '--absolute-git-dir').trim(), 'set-aside', `${stamp}-${process.pid}`);
  const moved = [];
  try {
    for (const x of inWay) {
      const from = path.join(ROOT, x.file);
      const to = path.join(aside, path.relative('data/runs', x.file));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      moved.push({ ...x, from, to });
      if (x.code === 'A ') run('reset', '-q', '--', x.file);
      else if (x.code !== '??') run('checkout', 'HEAD', '--', x.file);
    }
    run('merge', '--ff-only', target);
  } catch (e) {
    const lost = [];
    for (const m of moved) {
      try { fs.renameSync(m.to, m.from); if (/^[MA]/.test(m.code)) run('add', '--', m.file); } catch (e2) { lost.push(`  ${m.file}: ${fs.existsSync(m.to) ? `kept at ${m.to}` : 'back in place, but not staged'} (${e2.message.slice(0, 120)})`); }
    }
    stop(4, `Could not get up to date with GitHub: ${e.message}\n${lost.length ? `Some files could not be put back fully:\n${lost.join('\n')}` : 'The files moved out of the way were put back.'}`);
  }
  const text = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : null);
  console.error(`Uncommitted record files were in the way of GitHub's version, so they were moved (not deleted):\n${moved.map((m) =>
    `  ${m.file}\n    now at ${m.to}\n    ${text(m.from) === text(m.to) ? 'same content as GitHub' : 'DIFFERENT from GitHub: check whether it holds anything GitHub lacks'}`).join('\n')}`);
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
  if (!['check', 'claim', 'pull'].includes(cmd)) stop(2, 'Use: pull | check [<run-id>] | claim <run-id> --by cloud|office [--tam ..] [--compare ..] [--desktop ..]');
  pull();
  if (cmd === 'pull') return console.log('Up to date with GitHub.');
  const run = a || fs.readFileSync(path.join(RUNS, 'LATEST'), 'utf8').trim();
  if (!/^\d{4}-\d{2}-\d{2}_\d{4}$/.test(run) || !status(run)) stop(2, `No finished check called ${run}`);
  if (cmd === 'claim') claim(run, rest);
  else console.log(JSON.stringify({ run, note: 'null = not decided yet, ask Nik. Anything else is decided: do not ask or do it again.', updates: status(run) }, null, 1));
}

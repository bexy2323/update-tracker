---
name: tax-website-check
description: Run the Malaysian tax-website update check in this repo. It visits every site in config/sources.yaml (HASiL, MyTax, LOM gazette, MySST, Customs, MOF, MIDA, CTIM, Parlimen, MySToDS, MDEC, RDS, HRD Corp), compares each page with its last snapshot, reviews what changed, writes updates.json and the report, then offers a Tax A Minute, a comparison and a Desktop save for each real update and checks the team's tracker workbook (read only). Use it for every scheduled check run (09:21, 13:21 and 16:38 MYT, Mon–Fri) and whenever the user asks to "check the websites", "run the tracker", "any new updates" or "check for tax updates". Do not use the user-level tax-updates-tracker skill for this: that one writes to the Excel workbook, and the user stopped those writes on 16 Dec 2026.
---

# Tax website update check

CLAUDE.md in the repo root is the runbook and the source of truth. This skill puts its steps in order and adds what earlier runs learned. If the two ever disagree, follow CLAUDE.md and the user's latest instructions.

IDs for OneDrive, SharePoint and Desktop folders are in `reference.md`, next to this file. The helper scripts are in `scripts/`. Run the Node helpers with `NODE_PATH=$(npm root -g)` (they need playwright and docx).

## Standing rules (from the user)

- Reports go in the chat. **Never send email.**
- **Never write to the tracker workbook** "Year 2026 - Tax Updates - Publications.xlsx". Only read it, and tell the user which rows to key in.
- Never invent an update, date or link. If a document can't be opened, say so.
- Never edit `data/snapshots/` by hand.
- Ask with AskUserQuestion before each Tax A Minute, comparison and Desktop save.
- Desktop uploads use `conflictBehavior: fail`, so they never overwrite. Tax-A-Min uploads use `replace`.
- Don't bypass firewalls or bot protection, and don't log in to sites for the user. HRD Corp is always a manual check: https://hrdcorp.gov.my/circulars
- When it is unclear which tracker section an item belongs in, ask the user. Don't guess.
- Commit messages end with the session's Co-Authored-By and Claude-Session trailer lines. Push to `claude/cool-cerf-dsfp4z`, retrying network errors after 2s, 4s, 8s and 16s.

## 1. Run the check

```bash
git fetch origin claude/cool-cerf-dsfp4z && git checkout claude/cool-cerf-dsfp4z && git pull --ff-only origin claude/cool-cerf-dsfp4z && npm ci
node src/check.js > "$SCRATCH/check.log" 2>&1     # in the background, time limit ≥ 1 hour
```

- If the pull is blocked by record files in `data/runs/<run-id>/`, run `node src/choices.js pull`, then `npm ci`. It moves only those files to `.git/set-aside/`. Never delete them or force; on exit 4, tell the user.
- A full run takes 15–25 minutes. Wait for the background task to finish; don't poll with sleep.
- If the run stops before it writes `changes.json`, run `git checkout -- data/snapshots/` and then run it again.
- `data/runs/LATEST` holds the run id, e.g. `2026-12-29_1638`.

Print the changes in compact form:

```bash
R=$(cat data/runs/LATEST); python3 - <<EOF | cut -c1-450
import json; d=json.load(open('data/runs/$R/changes.json'))
for c in d.get('changed',[]):
    print('\n##',c.get('id'),'|',c.get('section'))
    for k in ('new_items','removed_items','text_changes','new_form_years','new_forms'):
        for i in c.get(k) or []: print(' ',k[:4],json.dumps(i,ensure_ascii=False))
for k in ('needs_login','manual_check','errors','baselined'):
    for e in d.get(k,[]): print(k,e.get('source'),e.get('url'),str(e.get('error',''))[:100])
EOF
```

## 2. Decide which changes are real updates

**Usually noise. Leave these out:**
- Feeds scrolling: items that drop off the LOM or MySST "latest" lists.
- Rotating banners, counters, menus and reordered lists.
- Customs tender and disposal notices.
- A CTIM repost of an item reported before.
- LOM orders that aren't about tax. Examples: Employment Insurance System, Merchant Shipping, land reservations, Interest Schemes Act s.73(1) exemption notices.
- If you can't tell from the title, open the PDF.

**Always reported:**
- Every new HASiL media release, whether or not it is about tax.
- New or revised filing programmes.
- New form years.
- Each new HASiL e-Invoice infographic (open the image).
- P.U.(A)/(B) orders on tax, customs, excise, sales or service tax, or stamp duty.
- Public rulings, guidelines, FAQs, Service Tax and Sales Tax Policies, and MIDA tax incentive items.

**Opening documents:**
- Most pages and PDFs: `node src/peek.js <url>`.
- HASiL files: `curl -sSL --retry 3 -A 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0' -o f.pdf <url>`. Without the browser UA, HASiL's firewall blocks the download. Then `pdfinfo` and `pdftotext -layout`.
- customs.gov.my: add `--http1.1` to curl.
- LOM `processFile.php?...` links: `scripts/lom-pdf.js "<url>"` prints the direct PDF URL; take the last http line that isn't the viewer.
- To list every link on a page: `scripts/links.js <url>`.
- Image items (MyTax banners, infographics): download them with the UA above and look at them with Read.

**Finding what an update replaces.** Search the document for "replaces", "supersedes", "menggantikan", "dikeluarkan pada" or "amends", and the P.U.(A) it amends. Then look for the earlier document's link, in this order:
1. The same site's list pages.
2. `git log -p -- data/snapshots/<check-id>.json | grep href`. This shows every link the tracker has seen.
3. Wayback: `https://archive.org/wayback/available?url=<url>&timestamp=YYYYMMDD`. Pages on web.archive.org itself are blocked here; only the API answers.
4. The user's Desktop through the Microsoft 365 connector. For example, earlier versions of HASiL guidelines are in `!!HASIL websites\Guidelines\<topic>\`. Check the text, e.g. the "issued on" date, before using one.

Check every link before using it. HASiL sometimes deletes old files, and the URL then returns an HTML "Page not found" page: run `file f.pdf`. If you can't find the earlier document, write a note in `replaces_link` instead of a URL. LOM principal orders have no stable link: say "search P.U.(A) NNN/YYYY on lom.agc.gov.my".

## 3. Write the results

Write `data/runs/$R/updates.json`, using the schema in CLAUDE.md step 4 (`[]` if there are no updates).
- **`tax_a_minute`:** `true` only for rulings and guides: gazette orders, public rulings, guidelines, FAQs, and Service Tax or Sales Tax Policies.
- **Media releases:** `change_type` `new`, `tax_a_minute` false.

Then:

```bash
node src/report.js
git add data reports && git commit -m "Check run $R: <N> update(s)" && git push -u origin claude/cool-cerf-dsfp4z
```

## 4. Chat summary

For each update, give:
- the title
- the publication date
- what changed and what it replaces
- its link
- the previous document's link

Then list sites that need sign-in, sites that couldn't be reached (with the HTTP code), and the HRD Corp manual check link. If there are no updates, say so in one line, plus the site status.

## 5. Tracker workbook check (read only, skip if there are no updates)

1. Download the latest copy with `read_resource` and `?as=file` (the URI is in reference.md).
2. Run `python3 src/tracker_xlsx.py sections <xlsx>`, then `find <xlsx> "<number or key words>"` for each update.
3. In the chat, say whether each update is already in the sheet (give its row and No). If it isn't, give the row to key in: section, date, title in the section's style, link, and the comparison link for column F.

Sections:
- **IRB:** HASiL, Parlimen, MOF, MIDA
- **Customs:** RMCD, MySST
- **Gazette:** P.U. orders, titled "P.U. (A) NNN/2026 TITLE IN CAPITALS"
- **Others:** court cases, and RDS as "RDS - <title>"
- **CTIM:** CTIM items

Record the result in `tracker.json`.

## 6. Ask, then act

**Two chats, one set of choices.** The user may answer in the cloud chat or in the office chat
on his computer. The shared record is `data/runs/<run-id>/choices.json` on GitHub; use it so no job is done twice:
- **Before asking:** `node src/choices.js check <run-id>`. Ask only about what is `null`. Tell the user what was
  already decided, and in which chat. If nothing is `null`, do not ask.
- **When he answers, before any work, upload or save:** `node src/choices.js claim <run-id> --by cloud`
  (`--by office` in the office) with `--tam`, `--compare` and `--desktop`: the indexes he chose, or `none`. Give only the kinds he answered.
- **Exit 3:** already chosen in the other chat. Do not do that work. Tell the user, and claim only what is left.
- **Exit 4:** GitHub could not be reached. Do not start the work; try again, then tell the user.
- This also applies when he answers an old question from an earlier check. If he plainly asks for a job to be redone, redo it.

Ask with one AskUserQuestion call holding up to 3 questions. Before asking, explain each candidate in the chat: what it is, its key points, and what changed.
- **Tax A Minute:** only for updates with `tax_a_minute: true`.
- **Comparison:** only for amendments and replacements whose old version you found.
- **Desktop save:** give the folder and file name.

The user may answer in free text, e.g. "combine X, Y and Z into one Tax A Minute", "WhatsApp message only" or "skip". Follow that.

**Tax A Minute** (`tax-a-minute` skill):
1. Write a JSON spec like `scripts/tam-spec-example.json`. Keep the click-bait title to 100 characters or fewer.
2. Build it with `node scripts/build-tam.js spec.json "<output_dir>/Tax A Minute - <name>.docx"`. Get the output folder from `node src/tam.js list`.
3. Render it with soffice and check it fits one page.
4. Send it with SendUserFile, paste the WhatsApp message, and upload it to the OneDrive Tax-A-Min folder with `replace`.
5. Record `tax-a-minute.json`.

**Comparison** (`doc-compare` skill):
1. Run its `compare.py OLD NEW comparisons/<slug> --title "<Doc> Changes"`.
2. Add `<meta name="claude:search" ...>` to index.html.
3. Create the page with `mcp__claude-artifacts__publish_files`: icon `compare`, files index.html, data.json and pages/*.
4. Tell the user you "created" the artifact, not "published" it, and that it stays private until they share it.
5. Summarise the main changes in a table.
6. Record `comparisons.json`.

**Desktop save:**
1. List the target folder first and match how it is laid out.
2. Upload with `sharepoint_upload_file`, passing the file as a reference: `sha256:<hash>:<abs path>`, plus `expectedBytes` and `conflictBehavior: fail`.
3. **Gazette:** add a row to `_Gazette Download Index.xlsx`. Download it, edit it with openpyxl keeping everything else, then save it with `sharepoint_update_file` and `ifVersion`.
4. **SST:** update `SST_Malaysia_Industry_Reference.md` as its folder's CLAUDE.md says.
5. Record `desktop.json`.

Commit and push after each of these steps (`git add data reports comparisons`).

## Close

Call WrapUp, then give the final chat message. Keep it short: what was done, the links, and the rows to key in.

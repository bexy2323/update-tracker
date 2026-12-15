# Update tracker: runbook

This repo is an agent that checks the Malaysian tax websites in
`config/sources.yaml` for updates. It compares each page with the snapshot from
the last visit and reports what changed. The saved snapshots in `data/snapshots/`
are the agent's memory, and the git history of that folder keeps every past
visit.

Branch: `claude/cool-cerf-dsfp4z`. Commit and push all run results there.
Timezone for everything: Malaysia (MYT, UTC+8).
Reports are delivered in the chat of the session that runs the check. Do not send email.

## A check run (three times a day, 09:21, 13:21 and 16:38 MYT, Monday–Friday, in the user's session)

1. **Get up to date.**
   `git fetch origin claude/cool-cerf-dsfp4z && git checkout claude/cool-cerf-dsfp4z && git pull --ff-only origin claude/cool-cerf-dsfp4z`
   then `npm ci`.

2. **Visit every website.** Run `node src/check.js`. It visits every page, saves new
   snapshots and writes `data/runs/<run-id>/changes.json`.
   A full run takes about 15–25 minutes: run it in the background with a time
   limit of at least an hour. If it is stopped before it writes `changes.json`,
   restore the snapshots with `git checkout -- data/snapshots/` and run it again,
   or the changes on the pages it already saved would never be reported. `data/runs/LATEST`
   holds the run id. In that file:
   - `changed`: pages that differ from the last visit, with `new_items`,
     `removed_items`, `text_changes`, `new_form_years` and `new_forms`.
   - `unchanged`: same as last visit. Skip these.
   - `baselined`: first visit. A snapshot is saved and there is nothing to compare yet.
   - `needs_login`: sites that need the user's sign-in. They are not checked.
   - `manual_check`: sites that block automated visits (HRD Corp). They are not
     checked; give the user their links to check by hand.
   - `errors`: sites that could not be reached. The previous snapshot is kept.

3. **Review each change** in `changed` and decide whether it is a real update.
   Open the item to read it with `node src/peek.js <url>`, which works for web
   pages and PDFs. When a link points to a list page (for example MySST's "More"
   links go to the whole Service Tax Policy list), find the specific document
   on that page and link to it.
   - **Not an update:** layout or menu changes, rotating banners, counters,
     reordered lists, or an item that moved pages. Leave these out.
   - **Removed items:** report one only when a document was withdrawn or
     replaced, not when an old item simply scrolled off a "latest" list.
   - **Image items** (`"image": true`, e.g. MyTax announcement banners): download
     the image with `curl -sSL -A 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0' -o <scratch file> <href>`
     (HASiL's firewall blocks downloads without a browser user-agent) and look at it with the
     Read tool to see what it announces.
   - **HASiL e-Invoice infographics**
     (https://www.hasil.gov.my/en/e-invois/komunikasi-dan-hebahan/infografik/):
     every new infographic is an announcement to review. Open the image as
     above and report its title and content in English. HASiL publishes most of
     them in Malay only (titles end in "(BM)"); if an English version exists
     (title ending "(BI)"/"(EN)", or a file name ending -EN/-BI), link to that,
     otherwise give the BM link and say it is the Malay version.
   - **Forms** (`new_form_years` / `new_forms`): report a new year that is now
     available for a form, e.g. "Form BE 2026 now available".
   - **Return Form Filing Programmes** (`hasil-return-form-filing-programme`,
     which also covers the CGT, RPGT, MITRS s.82B / s.22EB and Labuan filing
     programme pages): report every new programme (e.g. "Return Form (RF)
     Filing Programme For The Year 2027"), a new filing programme page, and any
     revised programme or changed due date, with a direct link to the PDF or page.
     `change_type` is `new` (or `amendment` for a revision), `tax_a_minute` false.
   - **HASiL media releases:** report every new HASiL media release
     (`hasil-announcements-media`), whether or not it is about tax. Open the
     release (its PDF if there is one), give its title, date and a 1–2 sentence
     English summary, and link to it. `change_type` is `new`, `tax_a_minute`
     false. Media releases and news from other sources (Customs, MOF, MIDA)
     are reported only when they are tax updates.
   - **Relevance:** LOM P.U.(A), MOF, MIDA and the Principal Acts list must be
     relevant to tax or taxpayers in Malaysia. Parlimen and the LOM bills list
     are limited to Income Tax Act bills and Finance Bills. The keyword filter
     in `check.js` already narrows these, but use judgement too.
   - **RDS Tax Focus:** note publications worth covering in the monthly update class.

4. **Write `data/runs/<run-id>/updates.json`**: a JSON array with one object per
   real update (`[]` if none):
   ```json
   {
     "source": "<source name from changes.json>",
     "section": "<section from changes.json>",
     "title": "Short descriptive title of the change",
     "publication_date": "DD/MM/YYYY as published (or 'Not stated')",
     "change_type": "new | amendment | replacement | withdrawn | new form year",
     "summary": "What the update is and what it changes, in 1-4 sentences.",
     "replaces": "Name and date of the earlier guideline / public ruling / order it replaces or amends, or empty",
     "replaces_link": "Direct link to that earlier document, or a note saying why there is none, or empty",
     "link": "Direct link to the updated document",
     "tax_a_minute": true
   }
   ```
   Always fill in `replaces` when the document says it replaces, supersedes or
   amends an earlier guideline, public ruling, order or circular.

   **Previous document link.** Whenever `replaces` is filled in (and for every
   `replacement` or `amendment`), find the earlier document and put its direct
   link in `replaces_link`, so the user can compare the two. Look in this order:
   1. The same site: archive or "previous versions" lists (e.g. HASiL's public
      rulings page lists withdrawn rulings; LOM lists the principal order an
      amendment order amends), and the list page the new item came from.
   2. The snapshot history: `git log -p -- data/snapshots/<check-id>.json` shows
      every earlier link the tracker saw for that page.
   3. The Wayback Machine: `https://archive.org/wayback/available?url=<url>&timestamp=<YYYYMMDD>`
      for a copy taken before the new version came out (useful when the site
      overwrote the old file at the same URL). Use the `web.archive.org/web/<timestamp>/<url>`
      link it returns.
   Open the link with `node src/peek.js` to confirm it is the earlier document
   before using it. If it can't be found, write a short note instead of a URL,
   e.g. "Not available online: MySST replaced version 1 at the same URL". Never
   guess a link. The report, the Excel log and the chat summary show it as
   "Previous document".

   Set `tax_a_minute` to `true` only for **rulings and guides**: gazette orders
   (P.U.(A)/P.U.(B)), public rulings, guidelines and guides (LHDN, RMCD/MySST,
   MIDA and the like), FAQs, and RMCD Service Tax / Sales Tax Policies. Set it
   to `false` for everything else: new form years, infographics and banners,
   general announcements, news, bills, the Principal Acts list, RDS Tax Focus
   publications and events.

5. **Compile the report.** Run `node src/report.js`. It writes
   `reports/<run-id>.md`, `reports/<run-id>.html` and appends to
   `reports/updates-log.xlsx`.

6. **Save to the cloud folder.** `git add data reports && git commit -m "Check run <run-id>: <N> update(s)"`,
   then `git push -u origin claude/cool-cerf-dsfp4z`. If the push fails because
   of a network error, retry up to 4 times, waiting 2s, 4s, 8s and 16s.

7. **Notify the user in the chat** with a short summary: each update's title,
   publication date, what changed (and what it replaces or amends) and its
   link, plus the previous document's link for replacements and amendments,
   or say there are no updates. Also list the sites that need the user's
   sign-in, the sites that could not be reached, and each `manual_check` site
   with its link (e.g. "HRD Corp circulars, check manually:
   https://hrdcorp.gov.my/circulars"). Do not send email.

8. **Offer a Tax A Minute for each ruling or guide.** Run `node src/tam.js list`.
   It prints the updates with `tax_a_minute: true`, each with an `output_dir`.
   If the list is empty, stop here. Otherwise, after the step 7 summary,
   first explain each candidate in the chat: what the document is, what it
   covers and its key points (a short section-by-section rundown for long
   documents), so the user can decide. Only then ask with the AskUserQuestion
   tool (these are the buttons the user clicks):
   - **One candidate:** one question, "Generate a Tax A Minute for <title>?",
     with the options "Generate" and "Skip".
   - **Two or more:** a `multiSelect` question, "Which updates need a Tax A
     Minute?", with one option per candidate (label: short title, at most 5
     words; description: source, publication date and change type). A question
     takes at most 4 options, so put candidates 5–8 in a second question, and
     so on (up to 4 questions, 16 candidates). If there are more than 16, ask
     again for the rest.
   The user can also answer by typing (e.g. "none", or naming items); follow that.

   For each update the user picks, invoke the `anthropic-skills:tax-a-minute`
   skill with the Skill tool, one update at a time. In `args` give the title,
   source, publication date, what it replaces, the previous document's link
   (`replaces_link`), the summary and the link from `updates.json`, and tell it to save its files in that update's `output_dir`.
   The skill works from the source document, so open it with
   `node src/peek.js <link>` if the skill needs the text.

   Then write `data/runs/<run-id>/tax-a-minute.json`, one object per candidate:
   `{"index": <n>, "title": "...", "decision": "generated | skipped | failed",
   "output_dir": "...", "files": ["..."]}`. Commit and push:
   `git add data reports && git commit -m "Tax A Minute for check run <run-id>: <N> generated"`,
   then `git push -u origin claude/cool-cerf-dsfp4z` (same retry rule as step 6).
   Finally, send the generated files to the user with SendUserFile and paste
   each WhatsApp message into the chat.

   **Save to OneDrive.** Upload every generated Tax A Minute Word file to the
   user's OneDrive **Tax-A-Min** folder (Desktop → Tax-A-Min) with the
   Microsoft 365 connector's `sharepoint_upload_file`: driveId
   `b!c72TvkM-p0iQSpPohUQim6-Rg752vbpMoHl0EhzLiXnwydZ5nc8WRab_iwwqHHQU`,
   parentItemId `014X4HVWBXMOSNWD6ANVD2OXNGCBJAP3C5` (if that fails, find the
   folder again with `sharepoint_folder_search` for "Tax-A-Min"). Pass the file
   as a reference (`sha256:<hash>:<absolute path>`), `expectedBytes` set to the
   file's size, and `conflictBehavior: replace`, so a revised version overwrites
   the earlier one. Do the same whenever a Tax A Minute is revised. Give the
   user the OneDrive link it returns; if the upload fails, say so. If generation fails for an update,
   say so and mark it `failed`; never invent its content.

9. **Offer a comparison document for each revised document.** For every
   update that changes an existing source document (an `amendment` or
   `replacement`: a guideline, framework, checklist, guide, FAQ, form, public
   ruling, policy, order, and so on), ask the user with AskUserQuestion,
   after the step 7 summary (and the step 8 question, if any), whether to
   generate a comparison. First explain in the chat what changed between the
   versions, as far as you can tell, so the user can decide. Use the same button pattern as step 8: one candidate
   gets "Generate a comparison for <title>?" with "Generate" and "Skip"; two or
   more get a `multiSelect` "Which updates need a comparison document?".
   Never generate a comparison without asking first.

   For each update the user picks:
   1. **Old version:** the earlier document. Use `replaces_link` if it is a
      direct link, otherwise look for it as in step 4 (same site, snapshot
      history, Wayback Machine) and download it.
   2. If it can't be found online, look on the user's Desktop:
      `C:\Users\LimNikSern\OneDrive - YYC Holdings Sdn Bhd\Desktop`. It is
      synced to OneDrive, so search it with the Microsoft 365 connector:
      `sharepoint_search` with the document's title or file name (results in
      the user's OneDrive drive under `Documents/Desktop/...`, e.g.
      `!!HASIL websites/E-Invoice/...`), or list folders with `read_resource`
      on `file:///b!c72TvkM-p0iQSpPohUQim6-Rg752vbpMoHl0EhzLiXnwydZ5nc8WRab_iwwqHHQU/Desktop`.
      Use `read_resource` on a match to confirm from its text that it is the
      right earlier version (title, "updated on" date), then download the
      original file with `read_resource` on its uri plus `?as=file` (e.g.
      `file:///<driveId>/<itemId>?as=file`); the result gives the saved local
      path to use as the "old version". Tell the user which Desktop file was
      used (its full Desktop path). Only if the download fails, ask the user
      to attach that file.
   3. If it still can't be found, ask the user to attach the old document. Do
      not compare against a guessed or different document.
   4. **New version:** the latest document found by the check (`link`).
   5. Invoke the `anthropic-skills:doc-compare` skill with the old document as
      the "old version" and the new document as the "new version", and give
      the user the comparison link it publishes.

   Record the decisions in `data/runs/<run-id>/comparisons.json`, one object
   per candidate: `{"index": <n>, "title": "...", "decision": "generated |
   skipped | failed | waiting for old document", "old": "<link or path>",
   "new": "<link>", "comparison_link": "..."}`, then commit and push as in
   step 6.

10. **Log the updates in the team's tracker workbook.** The team keeps every
   update in "Year 2026 - Tax Updates - Publications.xlsx" on SharePoint
   (Technical Team site, Shared Documents:
   https://yycgroup.sharepoint.com/sites/TechnicalTeam494/Shared%20Documents/Year%202026%20-%20Tax%20Updates%20-%20Publications.xlsx?web=1),
   sheet **"Updates 2026"**. Many people use and edit this file. Skip this step
   when `updates.json` is `[]`. Only the updates in `updates.json` go in, not
   everything the sheet's own scope covers.
   1. **Download the latest copy** every time, because others edit it: Microsoft 365
      connector `read_resource` on
      `file:///b!2tr1_U5KbUSzcvpgt6pia63eOVcuVEFMgDzcIeYTPUodAOPo7wPtTKz_xhHnSOR7/016LAW25VL5YHVT75UIVHZPPP3ZXH6KBE4?as=file`
      (driveId `b!2tr1_U5KbUSzcvpgt6pia63eOVcuVEFMgDzcIeYTPUodAOPo7wPtTKz_xhHnSOR7`,
      itemId `016LAW25VL5YHVT75UIVHZPPP3ZXH6KBE4`; if that fails, find it with
      `sharepoint_search` for "Year 2026 - Tax Updates - Publications").
   2. **Check what is already there.** `python3 src/tracker_xlsx.py sections <xlsx>`
      shows each section's last entry. For each update, run
      `python3 src/tracker_xlsx.py find <xlsx> <identifier>` with its number or key
      words (e.g. `"405/2026"`, `"service tax policy no 9/2026"`, `"canon opto"`,
      or part of the file name in the link). The team often logs an item before
      the tracker does. If it is there, just tell the user (section, row, No).
   3. **Pick the section** (the sheet's Excel tables):
      - `IRB` (Table1): everything from HASiL/LHDN (public rulings, guidelines,
        FAQs, media releases ("Media Release: <English title>"), filing programmes,
        MyInvois/e-Invoice, forms), plus Parlimen bills, MOF and MIDA items.
      - `Customs` (Customs (SST) / Excise Duty etc.): RMCD, MySST, Service Tax /
        Sales Tax Policies, customs guides.
      - `Gazette` (Federal Gazette): P.U.(A)/P.U.(B) orders. Title as
        "P.U. (A) NNN/2026 TITLE IN CAPITALS AS GAZETTED".
      - `Others` (court cases / news / etc.): court cases ("X v Director General
        of Inland Revenue") and RDS Tax Focus ("RDS - <title>").
      - `CTIM`: CTIM circulars and technical updates.
      If it is not clear which section an update belongs in (a source or type
      not listed above, or it could fit more than one), do not guess: list it
      in the chat as "section unclear", with the options it could fit, and ask
      the user which section to use. Add it only after the user answers.
      Write the title in the style of the rows already in that section: the
      document's own name and number, e.g. "Service Tax Policy No. 8/2026 - <title>",
      "Public Ruling No. 6/2026 - <title>".
   4. **Ask first.** Before writing, list in the chat the rows already in the sheet
      and the proposed new rows (section, published date, title, link, and the
      comparison link for column F if there is one), and ask with AskUserQuestion
      ("Add these N rows to the Updates 2026 sheet?" with "Add" and "Don't add";
      the user may also edit rows by typing). Write only after the user agrees.
   5. **Write the rows.** Put them in a JSON file and run
      `python3 src/tracker_xlsx.py add <xlsx> <out.xlsx> <rows.json>`:
      `[{"section": "Customs", "date": "DD/MM/YYYY", "title": "...", "link": "<direct link>",
      "remarks": "", "remarks_link": ""}]`.
      - Column B: the publication date. Column C: the section's running number
        (the script copies the section's formula, or the next number for Others).
        Column D: the title, hyperlinked to the source document.
      - Column E (Update Class): always leave blank; the team fills it.
      - Column F (Remarks): leave blank, except when a step 9 comparison was
        generated for the update. Then set `remarks` to the comparison link and
        `remarks_link` to the same link.
      The script fills the next empty pre-formatted row in the section's table
      and changes nothing else in the workbook (images, other sheets, tables and
      formulas stay as they are). If it says a table has no empty row left, tell
      the user to add rows to that table in Excel; do not restructure the sheet.
      Check the result with `python3 src/tracker_xlsx.py find <out.xlsx> ...`.
   6. **Save in place on SharePoint.** Download the latest copy again and, if it
      changed since step 1, re-run steps 2 and 5 on it so nobody's edits are lost.
      Then replace the file with `sharepoint_update_file` (same driveId and itemId),
      passing the file as a reference (`sha256:<hash>:<absolute path>`) with
      `expectedBytes` set to its size. Never upload a copy elsewhere or under
      another name. If the save is refused because the file is locked or open
      for editing, say so and offer to try again later. SharePoint keeps the
      version history.
   7. **Check the save held.** About 5 minutes after saving (use a Monitor or
      background wait, not a foreground `sleep`), download the workbook again
      and run `python3 src/tracker_xlsx.py find` for each added row. People may
      have the file open while it is saved, and a later save from an older copy
      can overwrite the new rows. If every row is still there, say so. If any
      is missing, tell the user which ones (SharePoint's version history still
      has them) and offer to add them again (back to step 4, on the latest copy).
   8. Tell the user which rows were added (section, row, No) and record them in
      `data/runs/<run-id>/tracker.json`: one object per update,
      `{"index": <n>, "title": "...", "decision": "already in sheet | added | not added | skipped (no document yet) | added then overwritten",
      "section": "...", "row": <row>}`. Commit and push as in step 6.
   A "coming soon" placeholder with no document and no date is not logged; log
   it when the document is published.

11. **Save the new documents to the user's Desktop folders.** The Desktop
   (`C:\Users\LimNikSern\OneDrive - YYC Holdings Sdn Bhd\Desktop`) is synced to
   OneDrive (driveId `b!c72TvkM-p0iQSpPohUQim6-Rg752vbpMoHl0EhzLiXnwydZ5nc8WRab_iwwqHHQU`,
   folder listing: `read_resource` on `file:///<driveId>/Desktop` or on a folder's uri).
   Save only the updates the user approved for the Updates 2026 sheet in step 10
   (the same set, even if the workbook save itself failed). **Ask first:** with
   the step 10 question, list each item's proposed folder and file name, and save
   only after the user agrees.
   1. **Folder, following the layout already there** (list the folder first and
      match its sub-folders and file naming; create a missing year folder with
      `sharepoint_create_folder`):
      - HASiL → `!!HASIL websites\` (folder id `014X4HVWAEPTDDPQHP4NGJYBVGA6ZMSPZP`):
        `Public Ruling\<year>\` (named `PR6-2026 <title> <yyyymmdd>.pdf`),
        `Guidelines`, `FAQs`, `Practice Note`, `Framework`, `Forms`, `RF Filing`,
        `Key Media Release`, `GMT`, `Transfer Pricing`, `MITRS`, and
        `E-Invoice\` (`Guidelines`, `General FAQ`, `Industry Specific FAQ`,
        `MyInvois FAQ`, `ePOS`, `Framework`).
      - RMCD / MySST → `!!SST\` (folder id `014X4HVWCIV3L6QZ67TREZZNUMDSBVNSAR`),
        as mapped in that folder's `CLAUDE.md`: `Service Tax\Service Tax Policy\<year>\`,
        `Sales Tax\Sales Tax Policies\<year>\`, `Sales Tax\Guideline\`,
        `Service Tax\<industry folder>\` for industry guides, `Public Ruling\<year>\`,
        `Guideline\`, `Audit Framework\`, `SST 02 Form\`.
      - P.U.(A)/(B) → `!Federal Gazette\<year>\` (folder id `014X4HVWGGQQYEN4E2FRFZR4IO7ZRLL5EO`),
        named `PUA <no>-<year> - <TITLE IN CAPITALS>.pdf` with the title cut so the
        name is at most 128 characters before `.pdf`, as the existing files are.
      - Anything else → the closest existing Desktop folder: MIDA → `MIDA`, bills →
        `Bills`, Acts → `Act`, MOF / Budget → `Budget`, court cases → `Case studies`,
        HRD Corp → `HRDCorp`, a Labuan FSA or CTIM item on a HASiL topic → that
        topic's `!!HASIL websites` folder (e.g. GMT → `GMT`). If nothing fits,
        ask the user.
   2. **Download** the document (the `link`; PDFs and images with
      `curl -sSL --retry 3 -A 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0'`, into the
      scratchpad) and check it is the right file (`pdfinfo`/`file`, and its title).
   3. **Upload** with `sharepoint_upload_file` (driveId above, `parentItemId` = the
      target folder's id, the file as a reference `sha256:<hash>:<absolute path>`,
      `expectedBytes` = its size, `conflictBehavior: fail`). Never overwrite or
      delete a file there; if the name exists, tell the user (it is likely
      already saved).
   4. **Keep the folder indexes up to date:**
      - Gazette: add a row to `!Federal Gazette\_Gazette Download Index.xlsx`
        (columns Year, Gazette `PUA NNN-YYYY`, Title, File `<year>\<file name>`,
        Status `Downloaded`, Source used `Tracker link`, Tracker rows
        `Updates 2026!D<row>` from step 10, Notes). Download it with `?as=file`,
        add the row with a script that keeps the rest of the file as it is,
        check it, and replace it with `sharepoint_update_file`.
      - SST: update `!!SST\_Reference\SST_Malaysia_Industry_Reference.md` as its
        `CLAUDE.md` section 8 says: add the new document's row and link, mark it
        "LATEST", flag the version it replaces as superseded, bump
        `last_updated`. Read the whole file first, change only those lines, and
        save it with `sharepoint_update_file`. Do not move superseded PDFs.
   5. Tell the user where each file was saved (full Desktop path) and record it in
      `data/runs/<run-id>/desktop.json`: one object per item,
      `{"index": <n>, "title": "...", "decision": "saved | already there | skipped | failed",
      "path": "Desktop\\...", "indexes_updated": ["..."]}`. Commit and push as in step 6.

## Rules

- Never invent an update, a date or a link. If a document can't be opened, say
  so in the summary and give the best link available.
- Never edit files in `data/snapshots/` by hand.
- To add, remove or adjust a site, edit `config/sources.yaml`. The first run
  after that saves a new baseline for the affected check.

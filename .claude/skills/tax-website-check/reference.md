# IDs and locations

## Tracker workbook (READ ONLY)
- "Year 2026 - Tax Updates - Publications.xlsx", sheet "Updates 2026"
- Download: `read_resource` on
  `file:///b!2tr1_U5KbUSzcvpgt6pia63eOVcuVEFMgDzcIeYTPUodAOPo7wPtTKz_xhHnSOR7/016LAW25VL5YHVT75UIVHZPPP3ZXH6KBE4?as=file`
- Fallback: `sharepoint_search` "Year 2026 - Tax Updates - Publications"

## OneDrive (Desktop is synced here)
driveId `b!c72TvkM-p0iQSpPohUQim6-Rg752vbpMoHl0EhzLiXnwydZ5nc8WRab_iwwqHHQU`

| Folder / file | itemId |
|---|---|
| Tax-A-Min (Tax A Minute uploads, `replace`) | 014X4HVWBXMOSNWD6ANVD2OXNGCBJAP3C5 |
| !!HASIL websites | 014X4HVWAEPTDDPQHP4NGJYBVGA6ZMSPZP |
| !!HASIL websites\Public Ruling\2026 | 014X4HVWCXP3OX36OZ4JCZOQ4GIWSEQKUK |
| !!HASIL websites\Guidelines | 014X4HVWFQR4K52FCQOZBYYMNF6G4MUCAP |
| !!HASIL websites\Guidelines\44(6) | 014X4HVWCOKTDV3CQLN5E3EC7I7P2EQ4O3 |
| !!HASIL websites\Guidelines\CP204 (s.107C / CP204 guidelines and their appendices) | 014X4HVWGVHGWMCPEYR5EIYOE7J6YD2WOA |
| !!HASIL websites\Key Media Release | 014X4HVWEVNA7ZUPZ7SZA2LMCXAM4Y5IIN |
| !!HASIL websites\FAQs | 014X4HVWFT7DXCHU3PK5HYY5LLYOHIV2ZR |
| !Federal Gazette | 014X4HVWGGQQYEN4E2FRFZR4IO7ZRLL5EO |
| !Federal Gazette\2026 | 014X4HVWGLLFD4GV75GFEK57YWZKMLGZ6Z |
| !Federal Gazette\_Gazette Download Index.xlsx | 014X4HVWD4DHQXJSDA2ZCKQCIE66CXKAB6 |
| !!SST | 014X4HVWCIV3L6QZ67TREZZNUMDSBVNSAR |
| !!SST\_Reference\SST_Malaysia_Industry_Reference.md | 014X4HVWGNSJWOYLDQANHJJL4NVKPFAZG6 |

To list a folder, use `read_resource` on `file:///<driveId>/<itemId>`. To list the Desktop itself, use `file:///<driveId>/Desktop`.

## File naming on the Desktop
- **Public ruling:** `PR8-2026 <title> <yyyymmdd>.pdf`
- **Gazette:** `PUA <no>-<year> - <TITLE IN CAPITALS>.pdf`, with the part before `.pdf` at most 128 characters.
- **Guidelines:** HASiL's own file name, with `(dd-mm-yy)` added when earlier versions are in the same folder.

## Gazette index columns
Year · Gazette `PUA NNN-YYYY` · Title · File `2026\<file>` · Status `Downloaded` ·
Source used (`Tracker link` or `LOM link`) · Tracker rows `Updates 2026!D<row>` · Notes

## Tools
- doc-compare: `python3 -I <plugin>/doc-compare/skills/doc-compare/scripts/compare.py OLD NEW comparisons/<slug> --title "..."`
  (`<plugin>` = `/root/.claude/plugins/synced/<org>_<id>`; find it with `ls -d /root/.claude/plugins/synced/*/doc-compare`)
- Browser UA for HASiL downloads: `Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0`

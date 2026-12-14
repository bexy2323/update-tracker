#!/usr/bin/env python3
"""Read and add rows to the "Updates 2026" sheet of the team's tax tracker workbook
("Year 2026 - Tax Updates - Publications.xlsx" on SharePoint).

It edits only the sheet's XML and its relationships file inside the .xlsx, so
images, tables, formulas, styles and every other sheet stay exactly as they were.

Usage:
  python3 src/tracker_xlsx.py sections <xlsx>
      Each section (Excel table): last entry and free rows left.
  python3 src/tracker_xlsx.py find <xlsx> <text> [<text> ...]
      Rows whose title (column D) or links contain ALL the given texts
      (case-insensitive, spaces/punctuation ignored).
  python3 src/tracker_xlsx.py add <xlsx> <out.xlsx> <rows.json>
      Add rows. rows.json is a list of
        {"section": "IRB|Customs|Gazette|Others|CTIM", "date": "DD/MM/YYYY",
         "title": "...", "link": "https://...", "remarks": "", "remarks_link": ""}
      Each row goes in the first empty row after the section's last entry,
      inside the section's table, copying the styles of the last entry.
      Column C follows the section's numbering (formula, or the next number
      for Others). Column E is left blank. Column F gets "remarks" (linked to
      "remarks_link" when given).
"""
import datetime
import json
import re
import sys
import zipfile
from xml.sax.saxutils import escape

SHEET_NAME = "Updates 2026"
SECTIONS = {  # key -> Excel table name
    "IRB": "Table1",
    "Customs": "Customs_Table",
    "Gazette": "Gazette_Table",
    "Others": "Others_Table",
    "CTIM": "CTIM_Table",
}
NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
HL_TYPE = NS_REL + "/hyperlink"


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def unxml(s):
    return (s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"')
             .replace("&apos;", "'").replace("&amp;", "&"))


class Book:
    def __init__(self, path):
        self.path = path
        self.z = zipfile.ZipFile(path)
        wb = self.z.read("xl/workbook.xml").decode()
        rels = self.z.read("xl/_rels/workbook.xml.rels").decode()
        m = re.search(r'<sheet [^>]*name="%s"[^>]*r:id="([^"]+)"' % re.escape(SHEET_NAME), wb)
        rid = m.group(1)
        tgt = re.search(r'<Relationship [^>]*Id="%s"[^>]*Target="([^"]+)"' % rid, rels) or \
            re.search(r'<Relationship [^>]*Target="([^"]+)"[^>]*Id="%s"' % rid, rels)
        t = tgt.group(1).lstrip("/")
        self.sheet_path = t if t.startswith("xl/") else "xl/" + t
        self.rels_path = self.sheet_path.replace("worksheets/", "worksheets/_rels/") + ".rels"
        self.xml = self.z.read(self.sheet_path).decode()
        self.rels = self.z.read(self.rels_path).decode()
        self.shared = self._shared()
        self.links = self._links()
        self.tables = self._tables()

    def _shared(self):
        try:
            s = self.z.read("xl/sharedStrings.xml").decode()
        except KeyError:
            return []
        out = []
        for si in re.findall(r"<si>(.*?)</si>", s, re.S):
            out.append(unxml("".join(re.findall(r"<t[^>]*>(.*?)</t>", si, re.S))))
        return out

    def _links(self):
        targets = {}
        for rel in re.findall(r"<Relationship [^>]*/>", self.rels):
            i = re.search(r'Id="([^"]+)"', rel).group(1)
            t = re.search(r'Target="([^"]+)"', rel)
            targets[i] = unxml(t.group(1)) if t else ""
        links = {}
        for h in re.findall(r"<hyperlink [^>]*/>", self.xml):
            ref = re.search(r'ref="([^"]+)"', h).group(1)
            r = re.search(r'r:id="([^"]+)"', h)
            if r:
                links[ref] = targets.get(r.group(1), "")
        return links

    def _tables(self):
        out = {}
        for rel in re.findall(r"<Relationship [^>]*/>", self.rels):
            if "/table\"" not in rel:
                continue
            t = re.search(r'Target="([^"]+)"', rel).group(1)
            p = "xl/tables/" + t.split("/")[-1]
            x = self.z.read(p).decode()
            name = re.search(r'<table [^>]*displayName="([^"]+)"', x).group(1)
            ref = re.search(r'<table [^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"', x)
            totals = re.search(r'<table [^>]*totalsRowCount="(\d+)"', x)
            out[name] = {"path": p, "header": int(ref.group(2)), "end": int(ref.group(4)),
                         "totals": int(totals.group(1)) if totals else 0}
        return out

    def row_xml(self, r):
        m = re.search(r'<row r="%d"[ >].*?</row>|<row r="%d"[^>]*/>' % (r, r), self.xml, re.S)
        return m.group(0) if m else None

    def cell(self, ref):
        row = self.row_xml(int(re.sub(r"[A-Z]", "", ref)))
        if not row:
            return None
        m = re.search(r'<c r="%s"([^>]*?)(?:/>|>(.*?)</c>)' % ref, row, re.S)
        if not m:
            return None
        attrs, body = m.group(1), m.group(2) or ""
        v = re.search(r"<v>(.*?)</v>", body, re.S)
        if 't="s"' in attrs and v:
            return self.shared[int(v.group(1))]
        if 't="inlineStr"' in attrs:
            return unxml("".join(re.findall(r"<t[^>]*>(.*?)</t>", body, re.S)))
        return unxml(v.group(1)) if v else None

    def section_rows(self, key):
        t = self.tables[SECTIONS[key]]
        last_data = t["header"]
        for r in range(t["header"] + 1, t["end"] - t["totals"] + 1):
            if any((self.cell("%s%d" % (c, r)) or "").strip() for c in "BCD"):
                last_data = r
        free = [r for r in range(last_data + 1, t["end"] - t["totals"] + 1)
                if not any((self.cell("%s%d" % (c, r)) or "").strip() for c in "BCEF")]
        return t, last_data, free

    def entries(self):
        for key in SECTIONS:
            t = self.tables[SECTIONS[key]]
            for r in range(t["header"] + 1, t["end"] - t["totals"] + 1):
                d = (self.cell("D%d" % r) or "").strip()
                if d:
                    yield key, r, self.cell("B%d" % r), self.cell("C%d" % r), d, \
                        self.links.get("D%d" % r, ""), self.cell("F%d" % r) or "", self.links.get("F%d" % r, "")


def xl_date(v):
    try:
        return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(v)))).strftime("%d/%m/%Y")
    except (TypeError, ValueError):
        return v or ""


def cmd_sections(path):
    b = Book(path)
    for key in SECTIONS:
        t, last, free = b.section_rows(key)
        print("%-8s table %-14s header row %d, last entry row %d (%s, No %s): %s | %d free row(s)" % (
            key, SECTIONS[key], t["header"], last, xl_date(b.cell("B%d" % last)), b.cell("C%d" % last),
            b.cell("D%d" % last), len(free)))


def cmd_find(path, texts):
    b = Book(path)
    keys = [norm(t) for t in texts]
    n = 0
    for key, r, d, no, title, link, rem, remlink in b.entries():
        hay = norm(title) + " " + norm(link) + " " + norm(rem) + " " + norm(remlink)
        if all(k in hay for k in keys):
            n += 1
            print("%s row %d | %s | No %s | %s | %s%s" % (key, r, xl_date(d), no, title, link,
                                                       (" | F: " + (remlink or rem)) if (rem or remlink) else ""))
    if not n:
        print("NOT FOUND: " + " ".join(texts))


def set_cell(row, ref, inner, extra_attr=""):
    """Replace cell `ref` in row xml, keeping its style attribute."""
    m = re.search(r'<c r="%s"([^>]*?)(/>|>.*?</c>)' % ref, row, re.S)
    if m:
        s = re.search(r'\ss="(\d+)"', m.group(1))
        style = ' s="%s"' % s.group(1) if s else ""
        new = '<c r="%s"%s%s>%s</c>' % (ref, style, extra_attr, inner) if inner else '<c r="%s"%s/>' % (ref, style)
        return row[:m.start()] + new + row[m.end():]
    raise SystemExit("cell %s missing in row" % ref)


def cmd_add(path, out, rows_path):
    b = Book(path)
    rows = json.load(open(rows_path))
    xml, rels = b.xml, b.rels
    used = {int(x) for x in re.findall(r'Id="rId(\d+)"', rels)}
    next_rid = max(used) + 1 if used else 1
    new_links = []
    taken = {}
    for item in rows:
        key = item["section"]
        if key not in SECTIONS:
            raise SystemExit("unknown section %r" % key)
        t, last, free = b.section_rows(key)
        free = [r for r in free if r not in taken.get(key, [])]
        if not free:
            raise SystemExit("No empty row left in the %s table: extend it in Excel first." % key)
        r = free[0]
        taken.setdefault(key, []).append(r)
        cur_m = re.search(r'<row r="%d"[ >].*?</row>|<row r="%d"[^>]*/>' % (r, r), xml, re.S)
        if not cur_m:
            raise SystemExit("row %d not found" % r)
        # Fill the target row in place: it is pre-formatted inside the table, so
        # its own cell styles (borders, fonts) are kept.
        new = cur_m.group(0)
        if new.endswith("/>"):
            raise SystemExit("row %d has no cells to fill" % r)
        d, mth, y = [int(x) for x in item["date"].split("/")]
        serial = (datetime.date(y, mth, d) - datetime.date(1899, 12, 30)).days
        new = set_cell(new, "B%d" % r, "<v>%d</v>" % serial)
        prev = re.search(r'<row r="%d"[ >].*?</row>' % last, b.xml, re.S).group(0)
        prev_c = re.search(r'<c r="C%d"[^>]*>(.*?)</c>' % last, prev, re.S)
        prev_f = re.search(r"<f>(.*?)</f>", prev_c.group(1)) if prev_c else None
        nums = [float(b.cell("C%d" % x)) for x in range(t["header"] + 1, t["end"] - t["totals"] + 1)
                if re.fullmatch(r"\d+(\.0+)?", str(b.cell("C%d" % x) or ""))]
        no = int(max(nums or [0])) + len(taken[key])
        if prev_f:
            hdr = re.search(r"\$C\$(\d+)", prev_f.group(1)).group(1)
            new = set_cell(new, "C%d" % r, "<f>MAX($C$%s:C%d)+1</f><v>%d</v>" % (hdr, r - 1, no))
        else:
            new = set_cell(new, "C%d" % r, "<v>%d</v>" % no)
        new = set_cell(new, "D%d" % r, "<is><t>%s</t></is>" % escape(item["title"]), ' t="inlineStr"')
        new = set_cell(new, "E%d" % r, "")
        rem = item.get("remarks") or ""
        new = set_cell(new, "F%d" % r, "<is><t>%s</t></is>" % escape(rem) if rem else "",
                       ' t="inlineStr"' if rem else "")
        xml = xml[:cur_m.start()] + new + xml[cur_m.end():]
        for col, url in (("D", item.get("link")), ("F", item.get("remarks_link"))):
            if url and re.search(r'<hyperlink ref="%s%d"' % (col, r), xml):
                raise SystemExit("cell %s%d already has a hyperlink" % (col, r))
            if url:
                rid = "rId%d" % next_rid
                next_rid += 1
                rels = rels.replace("</Relationships>", '<Relationship Id="%s" Type="%s" Target="%s" TargetMode="External"/></Relationships>'
                                    % (rid, HL_TYPE, escape(url, {'"': "&quot;"})))
                new_links.append('<hyperlink ref="%s%d" r:id="%s"/>' % (col, r, rid))
        print("%s row %d: %s | No %d | %s" % (key, r, item["date"], no, item["title"]))
    if new_links:
        if "</hyperlinks>" in xml:
            xml = xml.replace("</hyperlinks>", "".join(new_links) + "</hyperlinks>", 1)
        else:
            raise SystemExit("sheet has no <hyperlinks> block")
    with zipfile.ZipFile(out, "w") as zo:
        for info in b.z.infolist():
            data = b.z.read(info.filename)
            if info.filename == b.sheet_path:
                data = xml.encode()
            elif info.filename == b.rels_path:
                data = rels.encode()
            zo.writestr(info, data, compress_type=info.compress_type)
    print("written", out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        print(__doc__)
    elif a[0] == "sections":
        cmd_sections(a[1])
    elif a[0] == "find":
        cmd_find(a[1], a[2:])
    elif a[0] == "add":
        cmd_add(a[1], a[2], a[3])
    else:
        print(__doc__)

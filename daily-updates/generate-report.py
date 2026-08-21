"""Turns one day's update.json into a Word report for the HOD's email chain.

    python generate-report.py 2026-08-21

Reads daily-updates/<date>/update.json and writes the .docx beside it. The
document design follows the project's other reports so a folder of these
reads as one series rather than a pile of separate documents.
"""

import json
import sys
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

INDIGO = "241E5C"
SAFFRON = "E8760C"
TEAL = "0F7A5F"
CLAY = "B23B2E"
MUTED = "78748C"
LINE = "D8D5E0"
TINT = "F5F4F9"


def build(entry: dict, out_path: Path) -> None:
    document = Document()
    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    section = document.sections[0]
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)

    # ---------------------------------------------------------------- helpers

    def para(text="", size=11, bold=False, align=None, before=0, after=6,
             colour=None, italic=False):
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.space_before = Pt(before)
        paragraph.paragraph_format.space_after = Pt(after)
        paragraph.paragraph_format.line_spacing = 1.15
        if align:
            paragraph.alignment = align
        if text:
            run = paragraph.add_run(text)
            run.font.size = Pt(size)
            run.bold = bold
            run.italic = italic
            if colour:
                run.font.color.rgb = RGBColor.from_string(colour)
        return paragraph

    def h1(number, text):
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.space_before = Pt(16)
        paragraph.paragraph_format.space_after = Pt(7)
        run = paragraph.add_run(f"{number}.  {text}")
        run.bold = True
        run.font.size = Pt(14)
        run.font.color.rgb = RGBColor.from_string(INDIGO)

    def item(heading, detail):
        """A bold lead-in and its explanation, kept in one paragraph so the
        pair never separates across a page break."""
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.left_indent = Cm(0.5)
        paragraph.paragraph_format.space_after = Pt(7)
        paragraph.paragraph_format.line_spacing = 1.15
        lead = paragraph.add_run(f"{heading}  ")
        lead.bold = True
        lead.font.size = Pt(10.5)
        lead.font.color.rgb = RGBColor.from_string(INDIGO)
        run = paragraph.add_run(detail)
        run.font.size = Pt(10.5)

    def bullet(text, size=10.5):
        paragraph = document.add_paragraph(style="List Bullet")
        paragraph.paragraph_format.space_after = Pt(3)
        run = paragraph.add_run(text)
        run.font.size = Pt(size)

    def shade(cell, colour):
        element = OxmlElement("w:shd")
        element.set(qn("w:val"), "clear")
        element.set(qn("w:fill"), colour)
        cell._tc.get_or_add_tcPr().append(element)

    def borders(table, colour=LINE):
        tbl = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            element = OxmlElement(f"w:{edge}")
            element.set(qn("w:val"), "single")
            element.set(qn("w:sz"), "4")
            element.set(qn("w:color"), colour)
            tbl.append(element)
        table._tbl.tblPr.append(tbl)

    def cell_text(cell, text, size=9.5, bold=False, colour=None):
        cell.text = ""
        paragraph = cell.paragraphs[0]
        paragraph.paragraph_format.space_before = Pt(2)
        paragraph.paragraph_format.space_after = Pt(2)
        run = paragraph.add_run(text)
        run.font.size = Pt(size)
        run.bold = bold
        if colour:
            run.font.color.rgb = RGBColor.from_string(colour)

    def table(headers, rows, widths):
        grid = document.add_table(rows=1 + len(rows), cols=len(headers))
        grid.alignment = WD_TABLE_ALIGNMENT.CENTER
        borders(grid)
        for index, width in enumerate(widths):
            grid.columns[index].width = Cm(width)
        for column, label in enumerate(headers):
            cell_text(grid.cell(0, column), label, bold=True, colour="FFFFFF")
            shade(grid.cell(0, column), INDIGO)
        for row_index, row in enumerate(rows, start=1):
            for column, value in enumerate(row):
                cell_text(grid.cell(row_index, column), value)
            if row_index % 2 == 0:
                for column in range(len(headers)):
                    shade(grid.cell(row_index, column), TINT)
        para(after=4)

    def callout(text, colour=SAFFRON, fill="FFF2E4"):
        grid = document.add_table(rows=1, cols=1)
        grid.alignment = WD_TABLE_ALIGNMENT.CENTER
        grid.columns[0].width = Cm(17.0)
        borders(grid, colour)
        cell = grid.cell(0, 0)
        shade(cell, fill)
        cell.text = ""
        paragraph = cell.paragraphs[0]
        paragraph.paragraph_format.space_before = Pt(4)
        paragraph.paragraph_format.space_after = Pt(4)
        paragraph.paragraph_format.line_spacing = 1.15
        run = paragraph.add_run(text)
        run.font.size = Pt(10)
        para(after=6)

    # ----------------------------------------------------------------- header

    when = date.fromisoformat(entry["date"])
    pretty = when.strftime("%d %B %Y")

    para("DSVV GPS  ·  DAILY PROGRESS REPORT", size=9.5, bold=True, colour=SAFFRON,
         after=2)
    para(entry["title"], size=20, bold=True, colour=INDIGO, after=3)
    para(pretty, size=11, colour=MUTED, after=10)

    rule = document.add_table(rows=1, cols=1)
    rule.columns[0].width = Cm(17.0)
    shade(rule.cell(0, 0), INDIGO)
    rule.cell(0, 0).text = ""
    rule.cell(0, 0).paragraphs[0].paragraph_format.space_before = Pt(0)
    rule.cell(0, 0).paragraphs[0].paragraph_format.space_after = Pt(0)
    para(after=8)

    para("Campus Navigation System for Dev Sanskriti Vishwavidyalaya, Haridwar",
         size=10, colour=MUTED, after=2)
    para("MCA Final Year Major Project  ·  Vivek Patidar", size=10, colour=MUTED,
         after=12)

    # ---------------------------------------------------------------- summary

    h1(1, "Summary")
    para(entry["summary"], size=11, after=8)

    number = 2

    # -------------------------------------------------------------- completed

    if entry.get("completed"):
        h1(number, "Work completed today")
        number += 1
        for row in entry["completed"]:
            item(row["heading"], row["detail"])

    # -------------------------------------------------------------- technical

    if entry.get("technical"):
        h1(number, "Technical detail")
        number += 1
        for row in entry["technical"]:
            item(row["heading"], row["detail"])

    # --------------------------------------------------------------- deployed

    if entry.get("deployed"):
        h1(number, "Deployed")
        number += 1
        table(
            ["What", "Where", "Reference"],
            [[row["what"], row["where"], row["reference"]] for row in entry["deployed"]],
            widths=[7.0, 4.0, 6.0],
        )

    # ---------------------------------------------------------------- metrics

    if entry.get("metrics"):
        h1(number, "Project status")
        number += 1
        table(
            ["Measure", "Value", "Note"],
            [[row["label"], row["value"], row.get("note", "")] for row in entry["metrics"]],
            widths=[5.4, 3.0, 8.6],
        )

    # --------------------------------------------------------------- blockers

    h1(number, "Blockers and decisions needed")
    number += 1
    if entry.get("blockers"):
        for row in entry["blockers"]:
            item(row["item"], f"{row['impact']}  Needs: {row['needs']}")
    else:
        para("None. Work is proceeding to plan.", size=10.5, colour=TEAL, after=6)

    # ------------------------------------------------------------------- next

    if entry.get("next"):
        h1(number, "Planned for tomorrow")
        number += 1
        for line in entry["next"]:
            bullet(line)

    # ---------------------------------------------------------------- commits

    if entry.get("commits"):
        h1(number, "Version control record")
        para("Commits made today, in the project repository.", size=10,
             colour=MUTED, after=6)
        table(
            ["Commit", "Description"],
            [[row["hash"], row["message"]] for row in entry["commits"]],
            widths=[3.0, 14.0],
        )

    para(f"Report generated {pretty}  ·  DSVV GPS", size=9, colour=MUTED,
         align=WD_ALIGN_PARAGRAPH.CENTER, before=16, after=0)

    document.save(str(out_path))


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1

    day = sys.argv[1]
    folder = Path(__file__).parent / day
    source = folder / "update.json"

    if not source.exists():
        print(f"No update.json in {folder}")
        return 1

    entry = json.loads(source.read_text(encoding="utf-8"))

    if entry.get("date") != day:
        print(f"update.json says date {entry.get('date')!r} but the folder is {day!r}")
        return 1

    out_path = folder / f"DSVV-GPS-Daily-Report-{day}.docx"
    build(entry, out_path)
    print(f"Written {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

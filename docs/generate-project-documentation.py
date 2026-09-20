# -*- coding: utf-8 -*-
"""Builds the full DSVV GPS project documentation as a Word document.

This is the submission document for the MCA viva: front matter, twenty-two
chapters, four appendices, five generated figures and numbered spaces for the
screenshots that have to be taken on a real device.

Everything factual in here was read out of the repository or the live database
rather than remembered, so regenerating after a change is the way to keep it
true.

Run:  python docs/figures/make-figures.py      (once, to draw the figures)
      python docs/generate-project-documentation.py
"""

import os

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.table import WD_ROW_HEIGHT_RULE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
FIGURES = os.path.join(HERE, "figures")
OUT = os.path.join(HERE, "DSVV-GPS-Project-Documentation.docx")

# Design tokens, taken from PROJECT-SPEC.md so the document matches the
# applications it describes.
INDIGO = "241E5C"
VIOLET = "3A2FA0"
SAFFRON = "E8760C"
TEAL = "0F7A5F"
CLAY = "B23B2E"
SKY = "1A5FA8"
INK = "171432"
MUTED = "78748C"
LINE = "D8D5E0"
PAPER = "F5F4F9"
SOFT = "FBFAFD"

document = Document()

normal = document.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10)
normal.paragraph_format.space_after = Pt(5)
normal.paragraph_format.line_spacing = 1.12


# ---------------------------------------------------------------------------
# Page setup
# ---------------------------------------------------------------------------


def portrait(section):
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(2.4)
    section.right_margin = Cm(2.0)
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(1.9)


portrait(document.sections[0])

# Usable text width, used everywhere a table or image has to fill the page.
WIDTH = 16.6


# ---------------------------------------------------------------------------
# Heading styles
#
# The built-in Heading styles are restyled rather than replaced by custom
# paragraphs, because Word's table of contents and navigation pane both read
# the style, not the formatting. A hand-formatted heading looks the same and
# builds no contents page.
# ---------------------------------------------------------------------------


def style_heading(name, size, colour, bold=True, before=16, after=6, italic=False):
    style = document.styles[name]
    style.font.name = "Calibri"
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.italic = italic
    style.font.color.rgb = RGBColor.from_string(colour)
    style.paragraph_format.space_before = Pt(before)
    style.paragraph_format.space_after = Pt(after)
    style.paragraph_format.keep_with_next = True
    style.paragraph_format.line_spacing = 1.05
    return style


style_heading("Heading 1", 16, INDIGO, before=20, after=8)
style_heading("Heading 2", 12, SAFFRON, before=11, after=3)
style_heading("Heading 3", 10.5, INDIGO, before=8, after=2)

# Captions live in their own styles so the List of Figures and List of Tables
# can be built from them by name, with real page numbers, and without the SEQ
# field machinery that chapter-numbered captions would otherwise need.
figure_caption = document.styles.add_style("Figure Caption", 1)
figure_caption.base_style = document.styles["Normal"]
figure_caption.font.size = Pt(9)
figure_caption.font.italic = True
figure_caption.font.color.rgb = RGBColor.from_string(MUTED)
figure_caption.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
figure_caption.paragraph_format.space_before = Pt(4)
figure_caption.paragraph_format.space_after = Pt(12)
figure_caption.paragraph_format.keep_with_next = False

table_caption = document.styles.add_style("Table Caption", 1)
table_caption.base_style = document.styles["Normal"]
table_caption.font.size = Pt(9)
table_caption.font.italic = True
table_caption.font.color.rgb = RGBColor.from_string(MUTED)
table_caption.paragraph_format.space_before = Pt(2)
table_caption.paragraph_format.space_after = Pt(12)


# ---------------------------------------------------------------------------
# Building blocks
# ---------------------------------------------------------------------------


def para(text="", size=10, bold=False, align=None, before=0, after=5,
         colour=None, italic=False, style=None, space=1.12, indent=0):
    paragraph = document.add_paragraph(style=style)
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    fmt.line_spacing = space
    if indent:
        fmt.left_indent = Cm(indent)
    if align is not None:
        paragraph.alignment = align
    if text:
        run = paragraph.add_run(text)
        run.font.size = Pt(size)
        run.bold = bold
        run.italic = italic
        if colour:
            run.font.color.rgb = RGBColor.from_string(colour)
    return paragraph


def rich(pieces, size=10, after=5, before=0, align=None, indent=0):
    """A paragraph mixing bold and plain runs: [("text", True), ("more", False)]."""
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_before = Pt(before)
    paragraph.paragraph_format.space_after = Pt(after)
    paragraph.paragraph_format.line_spacing = 1.12
    if indent:
        paragraph.paragraph_format.left_indent = Cm(indent)
    if align is not None:
        paragraph.alignment = align
    for text, bold in pieces:
        run = paragraph.add_run(text)
        run.font.size = Pt(size)
        run.bold = bold
    return paragraph


def h1(text):
    document.add_heading(text, level=1)


def h2(text):
    document.add_heading(text, level=2)


def h3(text):
    document.add_heading(text, level=3)


def bullet(text, size=10, bold_lead=None):
    paragraph = document.add_paragraph(style="List Bullet")
    paragraph.paragraph_format.space_after = Pt(2)
    paragraph.paragraph_format.line_spacing = 1.1
    if bold_lead:
        run = paragraph.add_run(bold_lead)
        run.font.size = Pt(size)
        run.bold = True
    run = paragraph.add_run(text)
    run.font.size = Pt(size)


def numbered(text, size=10):
    paragraph = document.add_paragraph(style="List Number")
    paragraph.paragraph_format.space_after = Pt(2)
    paragraph.paragraph_format.line_spacing = 1.1
    run = paragraph.add_run(text)
    run.font.size = Pt(size)


def shade(cell, colour):
    element = OxmlElement("w:shd")
    element.set(qn("w:val"), "clear")
    element.set(qn("w:fill"), colour)
    cell._tc.get_or_add_tcPr().append(element)


def borders(table, colour=LINE, size="4"):
    tbl = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:color"), colour)
        tbl.append(element)
    table._tbl.tblPr.append(tbl)


def no_borders(table):
    tbl = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "none")
        tbl.append(element)
    table._tbl.tblPr.append(tbl)


def cell_text(cell, text, size=9, bold=False, colour=None, align=None,
              italic=False, space_after=2):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(2)
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.line_spacing = 1.1
    if align is not None:
        paragraph.alignment = align
    for index, line in enumerate(str(text).split("\n")):
        if index:
            paragraph = cell.add_paragraph()
            paragraph.paragraph_format.space_before = Pt(0)
            paragraph.paragraph_format.space_after = Pt(space_after)
            paragraph.paragraph_format.line_spacing = 1.1
            if align is not None:
                paragraph.alignment = align
        run = paragraph.add_run(line)
        run.font.size = Pt(size)
        run.bold = bold
        run.italic = italic
        if colour:
            run.font.color.rgb = RGBColor.from_string(colour)


def keep_together(table):
    """Stop Word splitting a short table across a page break."""
    for row in table.rows:
        properties = row._tr.get_or_add_trPr()
        element = OxmlElement("w:cantSplit")
        properties.append(element)


def repeat_header(table):
    properties = table.rows[0]._tr.get_or_add_trPr()
    element = OxmlElement("w:tblHeader")
    element.set(qn("w:val"), "true")
    properties.append(element)


def make_table(headers, rows, widths, header_colour=INDIGO, size=8.5,
               caption=None, stripe=True, header_size=None):
    table = document.add_table(rows=1 + len(rows), cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    borders(table)

    for index, width in enumerate(widths):
        for row in table.rows:
            row.cells[index].width = Cm(width)

    for column, heading in enumerate(headers):
        cell_text(table.cell(0, column), heading, size=header_size or size,
                  bold=True, colour="FFFFFF")
        shade(table.cell(0, column), header_colour)

    for row_index, row in enumerate(rows, start=1):
        for column, value in enumerate(row):
            cell = table.cell(row_index, column)
            cell_text(cell, value, size=size)
            if stripe and row_index % 2 == 0:
                shade(cell, SOFT)

    repeat_header(table)
    if caption:
        para(caption, style="Table Caption")
    else:
        para(after=4)
    return table


def note(title, body, colour=SAFFRON, fill="FFF7EF"):
    """A tinted callout for a decision that has to be defended aloud."""
    table = document.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.columns[0].width = Cm(WIDTH)
    table.rows[0].cells[0].width = Cm(WIDTH)
    cell = table.cell(0, 0)
    shade(cell, fill)
    borders(table, colour=colour)

    cell.text = ""
    heading = cell.paragraphs[0]
    heading.paragraph_format.space_before = Pt(3)
    heading.paragraph_format.space_after = Pt(2)
    run = heading.add_run(title)
    run.bold = True
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor.from_string(colour)

    for line in body:
        paragraph = cell.add_paragraph()
        paragraph.paragraph_format.space_after = Pt(2)
        paragraph.paragraph_format.line_spacing = 1.1
        run = paragraph.add_run(line)
        run.font.size = Pt(9)

    keep_together(table)
    para(after=6)
    return table


def code(lines, size=8):
    """A monospaced listing on a tinted ground."""
    table = document.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.columns[0].width = Cm(WIDTH)
    table.rows[0].cells[0].width = Cm(WIDTH)
    cell = table.cell(0, 0)
    shade(cell, PAPER)
    borders(table, colour=LINE)

    cell.text = ""
    for index, line in enumerate(lines):
        paragraph = cell.paragraphs[0] if index == 0 else cell.add_paragraph()
        paragraph.paragraph_format.space_before = Pt(1 if index == 0 else 0)
        paragraph.paragraph_format.space_after = Pt(1)
        paragraph.paragraph_format.line_spacing = 1.0
        run = paragraph.add_run(line if line else " ")
        run.font.name = "Consolas"
        run.font.size = Pt(size)
        run.font.color.rgb = RGBColor.from_string(INK)
    keep_together(table)
    para(after=8)


# ---------------------------------------------------------------------------
# Figures and screenshot placeholders
# ---------------------------------------------------------------------------

FIGURE_INDEX = []
SHOT_INDEX = []


def figure(filename, caption, width=14.2):
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(8)
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.keep_with_next = True
    paragraph.add_run().add_picture(os.path.join(FIGURES, filename), width=Cm(width))
    para(caption, style="Figure Caption")
    FIGURE_INDEX.append(caption)


def _placeholder_cell(cell, number, title, instruction):
    """A reserved space, sized so the finished screenshot fits it exactly.

    The row height is set on the row itself rather than faked with spacing, so
    the page count of this document is the page count it will still have once
    the screenshots are pasted in.
    """
    shade(cell, SOFT)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    cell.text = ""

    label = cell.paragraphs[0]
    label.alignment = WD_ALIGN_PARAGRAPH.CENTER
    label.paragraph_format.space_before = Pt(0)
    label.paragraph_format.space_after = Pt(2)
    run = label.add_run("SCREENSHOT %s" % number)
    run.bold = True
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor.from_string(SAFFRON)

    name = cell.add_paragraph()
    name.alignment = WD_ALIGN_PARAGRAPH.CENTER
    name.paragraph_format.space_after = Pt(2)
    run = name.add_run(title)
    run.bold = True
    run.font.size = Pt(9.5)
    run.font.color.rgb = RGBColor.from_string(INDIGO)

    hint = cell.add_paragraph()
    hint.alignment = WD_ALIGN_PARAGRAPH.CENTER
    hint.paragraph_format.space_after = Pt(2)
    hint.paragraph_format.line_spacing = 1.1
    hint.paragraph_format.keep_with_next = True
    run = hint.add_run(instruction)
    run.italic = True
    run.font.size = Pt(8.5)
    run.font.color.rgb = RGBColor.from_string(MUTED)


# A phone screenshot inserted 4.8 cm wide comes to about this tall at the
# 9:19.5 aspect ratio Android uses, so the space reserved is the space used.
PHONE_HEIGHT_CM = 10.4
DASHBOARD_HEIGHT_CM = 8.2


def screenshot_pair(entries, height_cm=PHONE_HEIGHT_CM):
    """Two portrait phone screenshots side by side."""
    table = document.add_table(rows=1, cols=len(entries))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    column = WIDTH / len(entries) - 0.2
    borders(table, colour=LINE)
    table.rows[0].height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
    table.rows[0].height = Cm(height_cm)

    for index, (number, title, instruction, caption) in enumerate(entries):
        cell = table.cell(0, index)
        cell.width = Cm(column)
        _placeholder_cell(cell, number, title, instruction)
        SHOT_INDEX.append((number, caption))

    keep_together(table)

    # Captions sit in their own borderless row beneath, so both line up.
    strip = document.add_table(rows=1, cols=len(entries))
    strip.alignment = WD_TABLE_ALIGNMENT.CENTER
    no_borders(strip)
    for index, (number, _, _, caption) in enumerate(entries):
        cell = strip.cell(0, index)
        cell.width = Cm(column)
        cell.text = ""
        paragraph = cell.paragraphs[0]
        paragraph.style = document.styles["Figure Caption"]
        paragraph.paragraph_format.space_after = Pt(10)
        paragraph.add_run("Figure %s — %s" % (number, caption))
        FIGURE_INDEX.append("Figure %s — %s" % (number, caption))
    para(after=2)


def screenshot_wide(number, title, instruction, caption,
                    height_cm=DASHBOARD_HEIGHT_CM):
    """One landscape screenshot of the dashboard, full text width."""
    table = document.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.columns[0].width = Cm(WIDTH)
    table.rows[0].cells[0].width = Cm(WIDTH)
    borders(table, colour=LINE)
    table.rows[0].height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
    table.rows[0].height = Cm(height_cm)
    _placeholder_cell(table.cell(0, 0), number, title, instruction)
    keep_together(table)
    SHOT_INDEX.append((number, caption))
    caption_text = "Figure %s — %s" % (number, caption)
    para(caption_text, style="Figure Caption")
    FIGURE_INDEX.append(caption_text)


# ---------------------------------------------------------------------------
# Word fields: contents pages that fill themselves in
# ---------------------------------------------------------------------------


def field(paragraph, instruction, placeholder):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    run._r.append(begin)

    run = paragraph.add_run()
    text = OxmlElement("w:instrText")
    text.set(qn("xml:space"), "preserve")
    text.text = instruction
    run._r.append(text)

    run = paragraph.add_run()
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    run._r.append(separate)

    run = paragraph.add_run(placeholder)
    run.font.size = Pt(9)
    run.italic = True
    run.font.color.rgb = RGBColor.from_string(MUTED)

    run = paragraph.add_run()
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(end)


def update_fields_on_open():
    """Tell Word to fill the contents pages the first time the file opens."""
    settings = document.settings.element
    element = OxmlElement("w:updateFields")
    element.set(qn("w:val"), "true")
    settings.append(element)


def page_footer(section, text):
    footer = section.footer
    paragraph = footer.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(4)

    run = paragraph.add_run(text + "     ·     ")
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)

    field(paragraph, " PAGE ", "1")
    for run in paragraph.runs:
        run.font.size = Pt(8)
        run.font.color.rgb = RGBColor.from_string(MUTED)
        run.italic = False


def page_break():
    document.add_page_break()


def chapter_gap():
    """Space between chapters that run on rather than starting a new page.

    Per-chapter page breaks cost fourteen pages of white space in this document.
    Chapters are separated by air and a rule instead; `keep_with_next` on the
    heading style stops one being stranded at the foot of a page. To restore the
    conventional one-chapter-per-page layout, make this call page_break().
    """
    spacer = document.add_paragraph()
    spacer.paragraph_format.space_before = Pt(10)
    spacer.paragraph_format.space_after = Pt(0)
    rule = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), LINE)
    rule.append(bottom)
    spacer.paragraph_format.element.get_or_add_pPr().append(rule)


# ===========================================================================
#  FRONT MATTER
# ===========================================================================

for _ in range(3):
    para(after=0)

para("DSVV GPS", size=40, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER,
     colour=INDIGO, after=0)
para("Smart Campus Navigation and Information System",
     size=15, align=WD_ALIGN_PARAGRAPH.CENTER, colour=SAFFRON, after=6)
para("An Android application and web dashboard for Dev Sanskriti Vishwavidyalaya",
     size=11, align=WD_ALIGN_PARAGRAPH.CENTER, colour=MUTED, after=36)

para("PROJECT DOCUMENTATION", size=13, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, colour=INK, after=4)
para("Submitted in partial fulfilment of the requirements for the degree of",
     size=10.5, align=WD_ALIGN_PARAGRAPH.CENTER, colour=MUTED, after=2)
para("Master of Computer Applications (Data Science)",
     size=12, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, colour=INDIGO, after=36)

para("Dev Sanskriti Vishwavidyalaya, Haridwar, Uttarakhand",
     size=12, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para("Department of Computer Science", size=10.5,
     align=WD_ALIGN_PARAGRAPH.CENTER, colour=MUTED, after=30)

make_table(
    ["", ""],
    [
        ("Submitted by", "____________________________________________"),
        ("Enrolment / Roll number", "____________________________________________"),
        ("Programme and semester", "MCA (Data Science) — Final Year, Semester IV"),
        ("Project guide", "____________________________________________"),
        ("Head of Department", "____________________________________________"),
        ("Academic session", "2026"),
        ("Date of submission", "____________________________________________"),
    ],
    [5.6, 11.0],
    header_colour="FFFFFF",
    stripe=False,
    size=10,
)
page_break()

# ------------------------------------------------------------- certificate
h1("Certificate")

para(
    "This is to certify that the project entitled “DSVV GPS — Smart Campus Navigation "
    "and Information System” is a bona fide record of the work carried out by",
    after=10,
)
para("____________________________________________", size=12, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
para(
    "a student of the Master of Computer Applications (Data Science) programme in the "
    "Department of Computer Science, Dev Sanskriti Vishwavidyalaya, Haridwar, in partial "
    "fulfilment of the requirements for the award of the degree.",
    after=10,
)
para(
    "The work presented in this document was carried out by the candidate under my "
    "supervision during the academic session 2026. To the best of my knowledge, the "
    "system described here — a working Android application, a deployed web dashboard "
    "and the database behind them — is the candidate’s own work, and has not been "
    "submitted elsewhere for the award of any other degree or diploma.",
    after=40,
)

signature = document.add_table(rows=1, cols=2)
no_borders(signature)
for index, (role, name) in enumerate([
    ("Project Guide", "Department of Computer Science\nDev Sanskriti Vishwavidyalaya"),
    ("Head of Department", "Department of Computer Science\nDev Sanskriti Vishwavidyalaya"),
]):
    cell = signature.cell(0, index)
    cell.width = Cm(8.3)
    cell_text(cell, "\n\n____________________________\n\n" + role + "\n" + name, size=10)
para(after=30)

para("External Examiner", size=10, bold=True, align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
para("____________________________", size=10, align=WD_ALIGN_PARAGRAPH.RIGHT)
page_break()

# ------------------------------------------------------------- declaration
h1("Declaration")

para(
    "I declare that the project documented here, “DSVV GPS — Smart Campus Navigation "
    "and Information System”, is my own work, carried out for the Major Project of the "
    "MCA (Data Science) programme at Dev Sanskriti Vishwavidyalaya, Haridwar.",
)
para(
    "The design, the database schema, the source code of both applications and the "
    "content of this document are my own. Where third-party libraries, services or "
    "public data have been used, they are named in the technology stack in Chapter 3 "
    "and in the references in Chapter 22. The campus photographs and building "
    "information reproduced in the system were collected on the university campus with "
    "the permission of the department.",
)
para(
    "No part of this work has been submitted previously for the award of any degree or "
    "diploma at this or any other institution.",
    after=50,
)

para("Signature:  ____________________________", size=10.5, after=6)
para("Name:  ____________________________", size=10.5, after=6)
para("Enrolment number:  ____________________________", size=10.5, after=6)
para("Date:  ____________________________", size=10.5)
page_break()

# --------------------------------------------------------- acknowledgement
h1("Acknowledgement")

para(
    "I am grateful to the Head of the Department of Computer Science, Dev Sanskriti "
    "Vishwavidyalaya, for approving this project and for permitting the campus itself "
    "to be surveyed, photographed and mapped for it. A campus navigation system cannot "
    "be built from a desk; the permission to walk the paths with a GPS receiver and to "
    "photograph the buildings is what made the work possible.",
)
para(
    "I thank my project guide for the regular review of the work and for insisting, "
    "at several points, that a feature be defended rather than merely demonstrated. "
    "Several of the design decisions recorded in this document — the decision to build "
    "the university’s own footpath network rather than rely on a commercial routing "
    "service, and the decision to collect no personally identifying visitor data — "
    "took their present shape in those discussions.",
)
para(
    "I thank the staff of the hostels, the administrative block and the temple "
    "precinct for answering questions about timings, entry rules and in-charges, and "
    "the students who tested early builds of the application on their own phones and "
    "reported what did not work.",
)
para(
    "Finally, I thank my family for their support over the course of the project.",
    after=40,
)
para("____________________________", size=10.5, align=WD_ALIGN_PARAGRAPH.RIGHT, after=2)
para("Candidate", size=10, align=WD_ALIGN_PARAGRAPH.RIGHT, colour=MUTED)
page_break()

# ----------------------------------------------------------------- abstract
h1("Abstract")

para(
    "Dev Sanskriti Vishwavidyalaya occupies a campus of approximately 93 acres in "
    "Haridwar, Uttarakhand. A visitor arriving at the main gate — a guest, a parent, a "
    "candidate for admission, or a student on their first day — has no reliable way to "
    "find a particular hostel, department, office or temple. Printed boards are fixed "
    "to one location and asking for directions depends on finding somebody who knows.",
)
para(
    "General-purpose mapping applications do not solve this problem, and the reason is "
    "measurable rather than a matter of opinion. A survey of OpenStreetMap data within "
    "700 metres of the campus centre returned 129 mapped ways, not one of which was a "
    "footpath. Commercial walking directions are built on that data, so a request to "
    "walk between two campus buildings is routed out onto the public road and back: in "
    "one measured case, 1.67 kilometres to cover a distance of roughly 500 metres.",
)
para(
    "DSVV GPS answers this with two applications sharing one backend. An Android "
    "application for visitors provides a searchable campus map, detailed pages for "
    "every building and heritage site, an audio guide that reads each description "
    "aloud in English or Hindi using on-device speech, a QR code scanner that opens a "
    "place directly from its signboard, a 360-degree panorama viewer, an augmented "
    "reality bearing view, offline operation, and turn-by-turn walking navigation "
    "along the university’s own footpaths. A web dashboard allows university staff to "
    "manage every piece of this content — text, photographs, coordinates, opening "
    "times, QR signage and the footpath network itself — from a browser, without a "
    "developer and without a new release of the application.",
)
para(
    "The central technical contribution is the campus path network. Because no public "
    "dataset contains the university’s internal footpaths, the system provides tools "
    "for staff to capture them — by tracing lines over satellite imagery in the "
    "dashboard, or by walking a route with the mobile application recording a filtered "
    "GPS trace. Those lines are compiled on the phone into a routing graph, over which "
    "the application runs Dijkstra’s algorithm and derives turn-by-turn instructions "
    "from the geometry. The result needs no routing API call, consumes no quota and "
    "works with no network connection. At the time of writing the network holds 12 "
    "traced paths, 177 survey points and 2.90 kilometres of footpath.",
)
para(
    "The system runs entirely within the free tiers of the services it uses, collects "
    "no personally identifying information about visitors, and enforces every access "
    "rule in the database itself through PostgreSQL row level security rather than in "
    "client code. It comprises roughly 26,000 lines of TypeScript across the two "
    "applications and 1,165 lines of SQL, developed over 76 commits between 10 August "
    "and 9 September 2026.",
    after=14,
)

rich([("Keywords:  ", True),
      ("campus navigation, pedestrian routing, Dijkstra’s algorithm, React Native, "
       "Expo, Supabase, PostgreSQL, row level security, Mapbox, QR code wayfinding, "
       "text-to-speech, offline-first applications, bilingual interfaces.", False)],
     size=10)
page_break()

# ------------------------------------------------------- table of contents
h1("Table of Contents")

toc = document.add_paragraph()
field(toc, ' TOC \\o "1-2" \\h \\z \\u ',
      "The contents page fills itself in when this document is opened in Microsoft "
      "Word. If it has not, click here and press F9.")
page_break()

h1("List of Figures")
para(
    "Figures marked with a screenshot number are spaces reserved for captures taken "
    "on the device; every other figure is generated from the project’s own source "
    "code and live database.",
    size=9.5, colour=MUTED, after=10,
)
lof = document.add_paragraph()
field(lof, ' TOC \\h \\z \\t "Figure Caption,1" ',
      "This list fills itself in when the document is opened in Word. If it has not, "
      "click here and press F9.")
page_break()

h1("List of Tables")
lot = document.add_paragraph()
field(lot, ' TOC \\h \\z \\t "Table Caption,1" ',
      "This list fills itself in when the document is opened in Word. If it has not, "
      "click here and press F9.")
page_break()

page_footer(document.sections[0], "DSVV GPS — Project Documentation")


# ===========================================================================
#  1. INTRODUCTION
# ===========================================================================

h1("1.  Introduction")

h2("1.1  Background")
para(
    "Dev Sanskriti Vishwavidyalaya is a university in Haridwar, Uttarakhand, occupying "
    "a campus of approximately 93 acres. The campus combines academic blocks, "
    "residential hostels, administrative offices, a temple precinct, sports grounds "
    "and service facilities, connected by a network of internal footpaths rather than "
    "by public roads. It receives a continuous flow of people who do not know it: "
    "prospective students and their families, delegates attending programmes, "
    "visitors to the temples, and each year’s new intake of students.",
)
para(
    "Wayfinding on the campus today is handled by fixed signboards and by asking. Both "
    "have the same limitation: they work at the point where you already are, and give "
    "no help at the point where you are lost. Neither carries the information a "
    "visitor often needs before setting out — whether a building is open, whether "
    "entry requires permission, whether photography is allowed inside a temple, or how "
    "far away it is.",
)

h2("1.2  Statement of the Problem")
para(
    "The problem this project addresses has four distinct parts, each of which shaped "
    "a different part of the system:",
)
bullet(
    "a visitor cannot locate an unfamiliar building on a 93-acre campus, and no "
    "existing system on the campus helps them do so from wherever they are standing.",
    bold_lead="Wayfinding.  ",
)
bullet(
    "commercial mapping data contains none of the campus’s internal footpaths, so "
    "ordinary navigation applications route a pedestrian out onto the public road. "
    "This is quantified in Chapter 2.",
    bold_lead="Missing map data.  ",
)
bullet(
    "campus information changes. Timings shift, an in-charge is replaced, a building "
    "is renamed, a photograph becomes out of date. Any solution that requires a "
    "developer to make those changes will be inaccurate within a year of being handed "
    "over.",
    bold_lead="Content that goes stale.  ",
)
bullet(
    "heritage and spiritual sites carry practical rules — dress code, photography "
    "restrictions, best time to visit — that a visitor needs before arriving, not "
    "after being turned away at the entrance.",
    bold_lead="Context a map cannot carry.  ",
)

h2("1.3  Motivation")
para(
    "Two observations motivated the specific shape of this project rather than a "
    "general campus application.",
)
para(
    "The first is that the useful part of a campus navigation system is precisely the "
    "part no commercial provider will supply. Map tiles, satellite imagery and road "
    "routing are all available free at the scale this project needs. What is not "
    "available at any price is the university’s own knowledge of itself: which path "
    "runs behind which hostel, which of them has steps, when the temple opens, who is "
    "the warden of Panini Hostel. A system that captures that knowledge and keeps it "
    "editable is worth building; a system that merely re-presents Mapbox is not.",
)
para(
    "The second is that the people who hold that knowledge are not programmers. The "
    "administrative staff who know the timings and the wardens who know the buildings "
    "will only keep the data current if doing so requires nothing more technical than "
    "filling in a web form and dragging in a photograph. This is why roughly half of "
    "the engineering effort in this project went into the admin dashboard rather than "
    "into the visitor-facing application.",
)

h2("1.4  Objectives")
para("The project set out to achieve the following, all of which have been met:")
for index, item in enumerate([
    "Provide a searchable, filterable map of every building, heritage site and "
    "photography spot on the campus, with a detail page for each.",
    "Guide a visitor on foot along the university’s own footpaths rather than along "
    "public roads, including a step-free option for wheelchair users.",
    "Narrate each place in English and Hindi using on-device text-to-speech, with no "
    "audio files to record, store or download.",
    "Allow any place to be opened instantly by scanning a QR code printed on its "
    "signboard, and provide the tools to generate and print that signage.",
    "Allow university staff to manage all content themselves through a web dashboard, "
    "without SQL, without typing coordinates and without a developer.",
    "Continue to work when the network does not, which on a 93-acre campus is often.",
    "Record anonymous visitor statistics that are useful to the university while "
    "collecting no information that could identify a visitor.",
    "Operate entirely within the free tiers of the services used, with no recurring "
    "cost and no payment method on file.",
], start=1):
    numbered(item)

h2("1.5  Scope")
para(
    "The boundary of the project was fixed early, and holding it is the reason the "
    "system is complete rather than partially built in several directions at once.",
)
make_table(
    ["Within scope", "Deliberately outside scope"],
    [
        ("Android application for visitors, built and distributed",
         "iOS release. The codebase is cross-platform and an iOS bundle identifier is "
         "configured, but no iOS build was produced or tested."),
        ("Web dashboard for staff, deployed publicly on Vercel",
         "Integration with the university ERP or student records system."),
        ("Outdoor navigation across the campus footpath network",
         "Indoor navigation within building floors. Floor information is presented as "
         "a text guide instead."),
        ("Anonymous visitor counting and analytics",
         "Visitor accounts, logins or profiles of any kind."),
        ("Capture and editing of the campus footpath network",
         "Vehicle routing, parking guidance or shuttle tracking."),
        ("Bilingual interface and narration (English, Hindi)",
         "Additional languages. The interface table and database columns are "
         "structured to accept them; no third language is populated."),
        ("Photographs, 360° panoramas and an AR bearing view",
         "Full augmented-reality overlays anchored to buildings, which would require "
         "ARCore and a device whitelist."),
    ],
    [8.3, 8.3],
    caption="Table 1.1 — Project scope",
)

h2("1.6  How this Document is Organised")
para(
    "Chapters 2 to 4 establish what was built and why: the review of existing systems "
    "and the map-data survey that justifies the routing engine, the feasibility study, "
    "and the requirements. Chapters 5 to 7 cover design — architecture, database and "
    "security. Chapters 8 and 9 walk through the two applications screen by screen and "
    "are where the screenshots belong. Chapter 10 documents the routing engine in "
    "detail, and Chapters 11 to 14 cover the four cross-cutting features: language and "
    "audio, offline operation, QR signage, and analytics. Chapters 15 to 18 cover "
    "implementation, testing, deployment and results, and Chapters 19 to 21 close with "
    "limitations, future scope and conclusions. Four appendices carry the reference "
    "material: the schema, the configuration, the setup procedure, and a checklist of "
    "the screenshots to be inserted.",
)
chapter_gap()


# ===========================================================================
#  2. REVIEW OF EXISTING SYSTEMS
# ===========================================================================

h1("2.  Review of Existing Systems")

para(
    "Before building anything, the obvious question had to be answered honestly: the "
    "campus is already visible in Google Maps, so why is another application needed? "
    "This chapter answers that with a measurement rather than an assertion, and then "
    "reviews the alternatives that were considered and rejected.",
)

h2("2.1  General-purpose Mapping Applications")
para(
    "Google Maps, Apple Maps and similar services are excellent at what they are for: "
    "getting somebody to a destination along a public road network. Their view of a "
    "university campus, however, stops at the gate. A campus appears as a named "
    "polygon, sometimes with a handful of prominent buildings marked, and the interior "
    "is empty. The specific failures are:",
)
bullet(
    "individual hostels, departments and offices are not present as searchable "
    "destinations, so a visitor cannot navigate to “Panini Hostel” at all.",
    bold_lead="No interior destinations.  ",
)
bullet(
    "walking directions are computed over the road graph. Where the road graph inside "
    "the campus is empty, the router leaves the campus, follows the public road, and "
    "re-enters. This is measured in the next section.",
    bold_lead="No interior paths.  ",
)
bullet(
    "opening hours, entry rules, dress codes, wardens and contact numbers are "
    "university knowledge that no mapping provider holds and none will accept as bulk "
    "input from a student project.",
    bold_lead="No campus context.  ",
)
bullet(
    "on a campus of this size, phone signal is intermittent. A mapping application "
    "that requires connectivity to plan a route fails exactly where a visitor is most "
    "likely to be lost.",
    bold_lead="Connectivity assumption.  ",
)

h2("2.2  The Map Data Survey")
para(
    "The claim that campus footpaths are absent from commercial map data was tested "
    "rather than assumed. OpenStreetMap is the underlying source for a large part of "
    "the walking-route data used by consumer applications, and it is openly queryable, "
    "so it can be surveyed directly.",
)
para(
    "A query was run against the OpenStreetMap data within a 700-metre radius of the "
    "campus centre, returning every mapped way — the generic term covering roads, "
    "paths, tracks and footways — in that area. The result:",
)
make_table(
    ["Measurement", "Result", "Consequence"],
    [
        ("Mapped ways within 700 m of the campus centre", "129",
         "The area is not unmapped; it is mapped as roads only."),
        ("Of those, ways tagged as a footpath or footway", "0",
         "There is no pedestrian graph inside the campus for any router to use."),
        ("Routed walking distance, two campus buildings ≈ 500 m apart", "1.67 km",
         "The router leaves the campus, follows the public road and returns."),
        ("Ratio of routed distance to straight-line distance", "≈ 3.3 : 1",
         "This ratio is the basis of the detour detection described in §10.7."),
    ],
    [7.2, 2.6, 6.8],
    caption="Table 2.1 — OpenStreetMap coverage of the campus interior",
)
note(
    "Why this single measurement drove the architecture",
    ["A 1.67-kilometre walking route for a 500-metre journey is not a rounding error "
     "or a bad day for the routing service; it is the correct output of a router given "
     "a graph that contains no footpaths. No amount of tuning a request to a commercial "
     "directions API can fix missing input data.",
     "It follows that a campus navigation system that is genuinely useful must own its "
     "own path network. That conclusion produced the campus_paths table, the drawing "
     "tool in the dashboard, the GPS path recorder in the mobile application and the "
     "on-device routing engine — between them the largest single body of work in this "
     "project, and the subject of Chapter 10."],
)

h2("2.3  Commercial Campus and Indoor Mapping Platforms")
para(
    "Dedicated platforms for campus wayfinding exist — MazeMap, Pointr, Mappedin and "
    "similar products are used by universities and hospitals internationally. They "
    "solve the interior-mapping problem properly, including indoor floor plans and "
    "Bluetooth beacon positioning. They were reviewed and rejected on three grounds.",
)
bullet(
    "these are enterprise products sold on annual institutional contracts. The hard "
    "constraint on this project was that everything must run on free tiers with no "
    "payment method on file, because the department evaluates the system before any "
    "budget discussion takes place.",
    bold_lead="Cost.  ",
)
bullet(
    "they are hosted services. The campus data would live in a vendor’s system, and "
    "the university would depend on that vendor continuing to offer the service.",
    bold_lead="Ownership.  ",
)
bullet(
    "as a final-year Major Project the work must demonstrate design and implementation. "
    "Configuring a commercial platform demonstrates neither.",
    bold_lead="Academic purpose.  ",
)

h2("2.4  Comparison")
make_table(
    ["Capability", "Google Maps", "Commercial campus platform", "DSVV GPS"],
    [
        ("Search an individual hostel or department", "No", "Yes", "Yes"),
        ("Walking route on interior footpaths", "No", "Yes", "Yes"),
        ("Step-free / accessible route option", "No", "Usually", "Yes"),
        ("Campus timings, entry rules, wardens", "No", "Configurable", "Yes"),
        ("Audio guide in Hindi", "No", "Rare", "Yes"),
        ("QR signage generated for the campus", "No", "Sometimes", "Yes"),
        ("Works with no network connection", "Partially", "Varies", "Yes"),
        ("Edited by university staff themselves", "No", "Yes", "Yes"),
        ("Recurring cost", "Free", "Annual licence", "None"),
        ("Data owned by the university", "No", "No", "Yes"),
    ],
    [5.6, 3.0, 4.4, 3.6],
    caption="Table 2.2 — Comparison against the alternatives considered",
)

h2("2.5  Conclusions Drawn from the Review")
para(
    "Three conclusions were carried forward into the design. First, the system must "
    "hold its own footpath network, because no external source will supply one. "
    "Second, the map tiles themselves are not worth reimplementing — Mapbox’s free "
    "tier covers 50,000 map loads per month, far beyond this campus’s needs, so tiles "
    "and satellite imagery are consumed as a service while the routing on top of them "
    "is our own. Third, the content-editing tools are not a secondary convenience but "
    "the mechanism by which the system stays true after handover, and were therefore "
    "built first.",
)
chapter_gap()


# ===========================================================================
#  3. FEASIBILITY STUDY
# ===========================================================================

h1("3.  Feasibility Study")

h2("3.1  Technical Feasibility")
para(
    "The technology stack was fixed at the start of the project and was not "
    "substituted during development. Each choice is recorded here with the reason it "
    "was made, since each has to be defended.",
)
make_table(
    ["Layer", "Technology", "Why this choice"],
    [
        ("Mobile application", "React Native with Expo (TypeScript)",
         "One codebase for Android and iOS; Expo supplies the camera, speech, sensors "
         "and location modules as maintained packages rather than as native code to be "
         "written and kept working."),
        ("Web dashboard", "React 19 + Vite + TypeScript + Tailwind CSS 4",
         "Shares language, types and mental model with the mobile application. Vite "
         "builds the whole dashboard in a few seconds, which matters when the "
         "development loop is a browser refresh."),
        ("Database", "Supabase (managed PostgreSQL)",
         "Real PostgreSQL, so row level security, triggers, views and SQL functions "
         "are all available. 500 MB on the free tier against an estimated need under "
         "20 MB."),
        ("Media storage", "Supabase Storage",
         "1 GB free, and — decisively — the same authentication session secures both "
         "the database and the files. See the amendment note below."),
        ("Maps", "Mapbox GL JS (web), @rnmapbox/maps (mobile)",
         "50,000 map loads per month free, vector styles that suit the campus, offline "
         "tile packs on mobile, and a directions API used only as a fallback."),
        ("Audio guide", "expo-speech (on-device text-to-speech)",
         "No audio files to record, store, version or download; adding a language is a "
         "text field, not a recording session. Costs nothing and works offline."),
        ("Authentication", "Supabase Auth (email and password)",
         "Admin accounts only. Public sign-up is disabled and authorisation is a "
         "separate database table — see Chapter 7."),
        ("Dashboard hosting", "Vercel",
         "Free static hosting with automatic deployment from the repository, custom "
         "headers and HTTPS."),
        ("Mobile builds", "EAS Build",
         "30 cloud builds per month free, and over-the-air JavaScript updates without "
         "reinstalling the application."),
    ],
    [3.0, 4.4, 9.2],
    caption="Table 3.1 — Technology stack and the justification for each layer",
)

note(
    "Amendment during the project: media storage moved from Firebase to Supabase",
    ["The original plan used Firebase Storage. Firebase would not provision storage on "
     "the free Spark plan without a billing account attached, which breaks the "
     "no-payment-method constraint. Media was therefore moved to Supabase Storage.",
     "The replacement is more secure, not less. A Supabase Auth session does not "
     "authenticate against Firebase, so Firebase storage rules could not have "
     "distinguished a signed-in DSVV administrator from an anonymous stranger without "
     "building a custom token exchange. In Supabase the administrator’s existing login "
     "is the credential, and storage is governed by the same row level security "
     "mechanism as every table.",
     "The cost is capacity: 1 GB instead of 5 GB. This is what motivated compressing "
     "images to WebP in the browser before upload, described in §8.11."],
    colour=SKY, fill="EEF4FB",
)

h2("3.2  Economic Feasibility")
para(
    "The hard constraint was that the entire system must run with no recurring cost "
    "and no payment method registered with any provider. This was met. The table below "
    "gives each service’s free allowance against the measured or projected usage of "
    "this deployment.",
)
make_table(
    ["Service", "Free allowance", "Projected use", "Headroom"],
    [
        ("Supabase database", "500 MB", "Under 20 MB with all content and a year of "
         "analytics events", "> 25×"),
        ("Supabase Storage", "1 GB", "≈ 120 MB for the full campus at ~200 KB per "
         "compressed photograph", "≈ 8×"),
        ("Supabase egress", "5 GB / month", "Dominated by photographs; the compression "
         "pipeline is what keeps this inside the tier", "Comfortable"),
        ("Mapbox map loads", "50,000 / month", "A few thousand at realistic visitor "
         "numbers", "> 10×"),
        ("Mapbox Directions API", "100,000 requests / month", "Near zero — used only "
         "as a fallback when campus routing does not apply", "Very large"),
        ("Vercel hosting", "Free hobby tier", "A static bundle and its assets", "Ample"),
        ("EAS Build", "30 builds / month", "Rebuilt only when native dependencies "
         "change; JavaScript ships over the air", "Sufficient"),
        ("Text-to-speech", "Unlimited (on device)", "No server involved at all", "n/a"),
    ],
    [3.6, 3.4, 6.6, 3.0],
    caption="Table 3.2 — Free-tier allowances against projected usage",
)
para(
    "The only cost the university would eventually incur is the one-time Google Play "
    "developer registration fee, and only if public distribution through the Play "
    "Store is chosen over direct APK distribution. This is discussed in §17.5.",
)

h2("3.3  Operational Feasibility")
para(
    "Operational feasibility is the question of whether the system will still be "
    "correct a year after it is handed over. Three properties were designed to make "
    "that likely.",
)
bullet(
    "every field a visitor sees is editable from a web form. Nothing about the campus "
    "is compiled into the application. A change of timings is a change to a form field "
    "and takes effect on the next screen a visitor opens.",
    bold_lead="No developer in the update path.  ",
)
bullet(
    "coordinates are set by clicking a map, categories by picking from a list with the "
    "marker colour shown beside each option, photographs by dragging a file into the "
    "browser, and footpaths by drawing lines on satellite imagery. No coordinate is "
    "ever typed and no SQL is ever written.",
    bold_lead="Nothing technical is asked of staff.  ",
)
bullet(
    "the JavaScript of the mobile application can be replaced over the air through "
    "EAS Update. Only a change to native dependencies requires a new APK, and "
    "therefore a redistribution.",
    bold_lead="Updates without redistribution.  ",
)

h2("3.4  Legal, Privacy and Ethical Considerations")
para(
    "Three considerations were addressed during design rather than after the fact.",
)
rich([("Personal data.  ", True),
      ("The system holds no personal data about visitors. There are no visitor "
       "accounts, no device identifiers, no IP addresses and no location traces sent "
       "to the server. The two analytics tables hold a gate name and a timestamp, and "
       "a building reference and a timestamp, respectively — nothing that can be "
       "traced to a person even by whoever holds the database. This is analysed in "
       "Chapter 14.", False)])
rich([("Staff contact details.  ", True),
      ("Building records may contain the name, telephone number and email address of "
       "an in-charge or warden. This is contact information the university already "
       "publishes on signboards, and it is displayed only for the purpose of "
       "contacting that office. It is nonetheless personal data belonging to an "
       "identifiable person, and the decision to include it is recorded explicitly in "
       "§7.8 rather than left implicit.", False)])
rich([("Photographs and university identity.  ", True),
      ("The campus photographs, the university name and the emblem used in the "
       "application belong to the university. Their use here is with the department’s "
       "permission for an academic project. Any public distribution under a personal "
       "developer account requires that permission in writing, which is noted as an "
       "outstanding item in §17.5.", False)])
chapter_gap()


# ===========================================================================
#  4. REQUIREMENT ANALYSIS
# ===========================================================================

h1("4.  Requirement Analysis")

h2("4.1  User Classes")
make_table(
    ["User class", "Characteristics", "What the system must give them"],
    [
        ("Visitor",
         "Arrives at the main gate knowing a name or nothing at all. May not read "
         "English. Has an Android phone, intermittent signal, and no reason to create "
         "an account.",
         "Immediate use with no sign-up. Search and map. Spoken description. Walking "
         "directions. Operation without a connection."),
        ("New student",
         "On campus for weeks, learning where things are. Repeated use rather than a "
         "single visit.",
         "A browsable list of the whole campus, hostel and department detail, timings "
         "and facilities."),
        ("Pilgrim or heritage visitor",
         "Visiting the temple precinct rather than the academic campus. Needs cultural "
         "rather than institutional information.",
         "Tourist Mode, dress code, photography rules, best visiting time, 360° views, "
         "narration in Hindi."),
        ("Content administrator (staff)",
         "University employee. Not technical. Works in a browser on a desktop.",
         "Forms for every field, map-click coordinates, drag-and-drop photographs, "
         "QR generation, no SQL and no jargon."),
        ("Campus surveyor (staff or student)",
         "Walks the campus to capture footpaths. Uses the mobile application in the "
         "field and the dashboard afterwards.",
         "A GPS trace recorder that filters bad fixes, and a review tool that turns a "
         "trace into a published path."),
        ("Department / management",
         "Wants evidence that the system is used and which places attract visitors.",
         "Footfall counts, trends over time, peak hours and building popularity — "
         "without surveillance of individuals."),
    ],
    [3.4, 6.4, 6.8],
    caption="Table 4.1 — User classes and their requirements",
)

h2("4.2  Functional Requirements")
para(
    "Requirements are grouped by the subsystem that satisfies them. Every requirement "
    "listed here is implemented; the chapter that documents it is given in the last "
    "column.",
)

h3("4.2.1  Mobile application")
make_table(
    ["ID", "Requirement", "Ref."],
    [
        ("FR-01", "Display an interactive campus map with a marker for every active "
                  "building, tourist spot and photography spot, coloured by category.", "§9.4"),
        ("FR-02", "Filter the map by category and search all places by name, "
                  "alternative name or category, in either language.", "§9.4"),
        ("FR-03", "List every place, sorted by distance from the visitor once location "
                  "is available.", "§9.5"),
        ("FR-04", "Show a detail page per place with photographs, description, "
                  "timings, facilities, entry rules, floor guide and contacts.", "§9.6"),
        ("FR-05", "Read the description aloud in English or Hindi using on-device "
                  "text-to-speech, with play, pause and language switching.", "§11"),
        ("FR-06", "Scan a QR code and open the encoded building, tourist spot or "
                  "check-in action directly.", "§13"),
        ("FR-07", "Record an anonymous arrival when the main gate code is scanned, "
                  "suppressing repeat scans from the same device within one hour.", "§14"),
        ("FR-08", "Provide turn-by-turn walking navigation with voice guidance, "
                  "off-route detection and re-planning.", "§10"),
        ("FR-09", "Prefer the campus footpath network over the road network, and offer "
                  "a step-free route when requested.", "§10.4"),
        ("FR-10", "Provide an augmented-reality view showing the bearing and distance "
                  "to a destination through the camera.", "§9.11"),
        ("FR-11", "Display 360° panoramas for places that have one.", "§9.8"),
        ("FR-12", "Cache all campus data and allow the map tiles to be downloaded, so "
                  "the application works with no connection.", "§12"),
        ("FR-13", "Present the entire interface in English or Hindi, switchable at any "
                  "time and remembered between sessions.", "§11"),
        ("FR-14", "Support a light and a dark appearance, following the system setting "
                  "or an explicit choice.", "§9.13"),
        ("FR-15", "Record a GPS trace of a walked path and submit it for review "
                  "(reachable only through a staff QR code).", "§10.2"),
    ],
    [1.6, 12.4, 2.6],
    caption="Table 4.2 — Functional requirements: mobile application",
)

h3("4.2.2  Admin dashboard")
make_table(
    ["ID", "Requirement", "Ref."],
    [
        ("FR-16", "Authenticate staff by email and password and protect every route "
                  "behind that session.", "§8.2"),
        ("FR-17", "Show campus totals, the most-viewed buildings and recent check-ins "
                  "on a dashboard home page.", "§8.3"),
        ("FR-18", "Create, edit, deactivate and delete buildings, tourist spots and "
                  "photography spots.", "§8.4–8.7"),
        ("FR-19", "Set coordinates by clicking a map. Typing a coordinate is never "
                  "required.", "§8.5"),
        ("FR-20", "Upload photographs by drag and drop, compress them in the browser, "
                  "reorder them and choose a cover image.", "§8.11"),
        ("FR-21", "Provide an English and a Hindi field for every piece of text a "
                  "visitor reads, with an audio preview of the narration.", "§11.2"),
        ("FR-22", "Generate a QR code for every place, download it as a PNG, and print "
                  "signage sheets.", "§13"),
        ("FR-23", "Draw, edit and delete campus footpaths on satellite imagery, and "
                  "mark them step-free or lit.", "§10.2"),
        ("FR-24", "Review GPS traces submitted from the field and publish them as "
                  "paths.", "§10.2"),
        ("FR-25", "Report visitor trends, peak hours and building popularity over a "
                  "selectable period.", "§14.2"),
        ("FR-26", "Confirm before any deletion, and report the outcome of every save.",
         "§8.1"),
    ],
    [1.6, 12.4, 2.6],
    caption="Table 4.3 — Functional requirements: admin dashboard",
)

h2("4.3  Non-functional Requirements")
make_table(
    ["ID", "Requirement", "How it is met"],
    [
        ("NFR-01", "Usable by non-technical staff",
         "No SQL, no coordinates typed, no jargon in labels; empty states say what to "
         "do next; confirmation before deletion."),
        ("NFR-02", "Works without a network connection",
         "Stale-while-revalidate cache in device storage plus downloadable Mapbox "
         "offline tile packs; routing runs on the device."),
        ("NFR-03", "Responsive and legible on a phone in daylight",
         "Minimum body size chosen for outdoor reading; a full dark theme; every "
         "colour defined as a token in both modes."),
        ("NFR-04", "No personal data collected from visitors",
         "No accounts, no device identifiers, no IP logging; analytics tables hold "
         "only a timestamp and a place."),
        ("NFR-05", "Authorisation enforced by the database, not the client",
         "PostgreSQL row level security on every table; policies check an admins "
         "table, not a client-side flag."),
        ("NFR-06", "No secret committed to version control",
         "Only .env.example is tracked; the anon key is public by design and "
         "constrained by row level security."),
        ("NFR-07", "Operates inside free tiers",
         "Browser-side image compression, database-side aggregation of analytics, "
         "on-device routing instead of API calls."),
        ("NFR-08", "Content changes reach visitors without a release",
         "All content is read from the database at runtime; JavaScript changes ship "
         "over the air."),
        ("NFR-09", "Accessible routing for wheelchair users",
         "Each path carries a step-free flag; requesting an accessible route removes "
         "non-step-free edges from the graph."),
        ("NFR-10", "Degrades honestly when something fails",
         "Timeouts on network requests, a typed failure reason rather than a database "
         "message, and an explicit “showing saved data” state."),
    ],
    [1.8, 5.6, 9.2],
    caption="Table 4.4 — Non-functional requirements",
)

h2("4.4  Hardware and Software Requirements")
make_table(
    ["", "Development", "Deployment / end user"],
    [
        ("Operating system", "Windows 11", "Android 7.0 (API 24) or later on the "
                                           "visitor’s phone; any modern browser for staff"),
        ("Runtime", "Node.js with npm", "None — the APK is self-contained; the "
                                        "dashboard is static files"),
        ("Languages", "TypeScript, SQL, Python (documents)", "—"),
        ("Device hardware", "Android phone for testing",
         "GPS, camera, magnetometer (for the AR view), ~150 MB free storage"),
        ("Network", "Broadband for builds and deployment",
         "Any connection for the first load; none thereafter once cached"),
        ("Accounts required", "Supabase, Mapbox, Expo/EAS, Vercel, GitHub — all free",
         "None. The visitor creates no account."),
    ],
    [3.4, 6.0, 7.2],
    caption="Table 4.5 — Hardware and software requirements",
)

h2("4.5  Assumptions and Dependencies")
bullet("Visitors carry an Android phone with location services available. The "
       "application still functions without location, but distance sorting, "
       "navigation and the AR view do not.")
bullet("The campus outline and satellite imagery available from Mapbox are current "
       "enough for paths to be traced over them. Where they are not, the GPS path "
       "recorder provides the alternative.")
bullet("At least one member of staff is given a dashboard account and takes "
       "responsibility for content. The system does not degrade gracefully into "
       "nobody owning the data.")
bullet("The free tiers of Supabase, Mapbox, Vercel and EAS remain available on their "
       "present terms. Chapter 19 records this as a real risk rather than an "
       "assumption that can simply be made.")
chapter_gap()


# ===========================================================================
#  5. SYSTEM DESIGN
# ===========================================================================

h1("5.  System Design")

h2("5.1  Architecture")
para(
    "The system is a two-client, one-backend architecture with no application server "
    "of its own. Both clients talk directly to a managed PostgreSQL instance over its "
    "REST interface, and every access rule is enforced inside the database.",
)
figure("fig-architecture.png", "Figure 5.1 — System architecture")

para(
    "The three tiers are:",
)
rich([("Client tier.  ", True),
      ("The mobile application, used anonymously by visitors, and the admin dashboard, "
       "used by signed-in staff. They share a design system, a set of TypeScript types "
       "generated from the same schema, and several algorithms, but are separate "
       "applications with separate deployment paths.", False)])
rich([("Backend tier.  ", True),
      ("A single Supabase project providing PostgreSQL, authentication, file storage "
       "and an automatically generated REST API. Row level security policies attached "
       "to every table are what make it safe for a public client to hold a key to this "
       "API at all.", False)])
rich([("External services.  ", True),
      ("Mapbox for map tiles, satellite imagery and fallback road directions; Vercel "
       "for dashboard hosting; EAS for Android builds and over-the-air updates. None "
       "of them holds campus data.", False)])

h2("5.2  Why There Is No Server of Our Own")
para(
    "The obvious alternative architecture puts an API server — Express, FastAPI or "
    "similar — between the clients and the database. That was considered and rejected, "
    "and the reasoning is worth stating because it is the single most consequential "
    "architectural decision in the project.",
)
bullet(
    "a server would be a second place where access rules live. Rules in two places "
    "diverge. Putting them only in the database means a request that bypasses the "
    "application entirely — a script with the public key, which anyone can extract "
    "from the APK — is subject to exactly the same rules as the application itself.",
    bold_lead="Authorisation would be duplicated.  ",
)
bullet(
    "free hosting tiers for a persistent server either sleep after inactivity or "
    "expire. A visitor at the main gate cannot wait for a container to wake.",
    bold_lead="It would need somewhere to run.  ",
)
bullet(
    "the aggregation that a server would exist to perform is done better in SQL. The "
    "three analytics functions in §6.7 return ten rows where a naive client-side "
    "implementation would download every event row ever recorded.",
    bold_lead="It would add no capability.  ",
)
note(
    "The trade-off, stated plainly",
    ["Removing the server tier means the database is directly reachable by anyone "
     "holding the public key, and that key is inside every installed APK. This is safe "
     "only because row level security is correct. It moves the entire security burden "
     "onto the policies in Chapter 7, and it is the reason those policies were audited "
     "rather than merely written."],
)

h2("5.3  Module Decomposition")
make_table(
    ["Module", "Responsibility", "Principal source"],
    [
        ("Content management", "CRUD for buildings, tourist spots and photography "
                               "spots, including the bilingual fields",
         "admin-dashboard/src/pages/*FormPage.tsx"),
        ("Media pipeline", "Browser-side compression, upload, ordering, cover "
                           "selection, deletion",
         "admin-dashboard/src/lib/storage.ts"),
        ("QR subsystem", "Deep-link construction, code rendering, PNG download, "
                         "printable signage sheets",
         "lib/qr.ts, pages/QrCodesPage.tsx, components/qr/SignCard.tsx"),
        ("Path capture", "Drawing paths on imagery; reviewing GPS traces from the field",
         "pages/CampusPathsPage.tsx, app/record-path.tsx"),
        ("Analytics", "Aggregation in SQL, charts in the dashboard",
         "lib/analytics.ts, SQL functions in schema.sql"),
        ("Place data", "Fetching, caching and localising buildings, spots and photo "
                       "spots for the mobile client",
         "mobile-app/src/lib/places.ts, hooks/usePlaces.ts"),
        ("Routing engine", "Graph construction, shortest path, turn instructions, "
                           "progress tracking, fallback",
         "lib/campus-graph.ts, campus-steps.ts, route-progress.ts, directions.ts"),
        ("Narration", "Track selection, sentence splitting, speech control",
         "lib/narration.ts, hooks/useAudioGuide.ts"),
        ("Internationalisation", "276 interface phrases in two languages, plus "
                                 "localisation of database content",
         "mobile-app/src/lib/i18n.tsx"),
        ("Offline", "Stale-while-revalidate cache, Mapbox offline packs, connectivity "
                    "reporting",
         "lib/cache.ts, offlineMap.ts, net-status.ts, hooks/useCachedQuery.ts"),
        ("Theming", "Light and dark token sets for the mobile application",
         "lib/theme.ts, lib/ThemeContext.tsx"),
    ],
    [3.4, 7.0, 6.2],
    caption="Table 5.1 — Module decomposition",
)

h2("5.4  Principal Data Flows")
h3("5.4.1  Publishing a building")
para(
    "A member of staff signs in, opens the building form, types the name and "
    "description in both languages, clicks the map to place the pin, and drags in "
    "photographs. Each photograph is resized and re-encoded in the browser before "
    "upload; the storage policy verifies the session is an administrator; the returned "
    "public URLs are written into the row. On save, the row is inserted or updated "
    "subject to the row level security policy, and a database trigger stamps "
    "updated_at. The next time any visitor opens the map, the change is present — no "
    "build, no release, no cache to clear.",
)
h3("5.4.2  A visitor arriving at the gate")
para(
    "The visitor scans the board at the main gate. Android matches the dsvvgps:// "
    "scheme, opens the application at the check-in screen, and an anonymous row is "
    "inserted into visitor_checkins — a gate name and a timestamp, nothing else. The "
    "device stores the time locally so a second scan within the hour is not counted "
    "again. The visitor is then sent to the map, which loads from cache immediately "
    "and refreshes behind what is already on screen.",
)
h3("5.4.3  Walking to a building")
para(
    "The visitor chooses a destination and taps to walk there. The application checks "
    "whether both endpoints lie within 60 metres of a traced campus path. If they do, "
    "it builds a graph from the cached path geometry, runs Dijkstra’s algorithm over "
    "it, derives turn instructions from the resulting polyline, and begins tracking "
    "progress against that line — all on the device, with no request to any service. "
    "If they do not, it falls back to Mapbox walking directions and checks the result "
    "for the detour signature described in §10.7.",
)

h2("5.5  Design System")
para(
    "Both applications share one visual identity, defined once in PROJECT-SPEC.md and "
    "implemented as design tokens in each codebase: CSS custom properties in the "
    "dashboard, and a typed token object in the mobile application. No colour is "
    "hard-coded in a component in either project, which is what allows the mobile "
    "application to carry a complete dark theme without a second set of screens.",
)
make_table(
    ["Token", "Value", "Role"],
    [
        ("brand", "#694D23", "Primary — headers, buttons, active states"),
        ("brand-2", "#8C682C", "Gradient partner"),
        ("accent", "#9C5416", "Accent — highlights, QR badges, tourist markers"),
        ("teal", "#0F7A5F", "Success, “open now”, academic markers"),
        ("hostel", "#C97C12", "Hostel markers"),
        ("clay", "#B23B2E", "Temple markers"),
        ("sky", "#1A5FA8", "Administrative markers"),
        ("leaf", "#3E8E4E", "Sports markers"),
        ("paper", "#F8F5EE", "Page background — warm off-white"),
        ("line", "#E0DCCC", "Borders"),
        ("ink", "#282D24", "Primary text"),
        ("muted", "#74776B", "Secondary text"),
        ("subtle", "#8A8D81", "Faintest tier — hints, placeholders"),
    ],
    [4.0, 3.4, 9.2],
    caption="Table 5.2 — Colour tokens shared by both applications and the printed signage",
)
para(
    "Both applications set the same three faces: Playfair Display for editorial "
    "headings, Manrope for interface labels and numbers, and DM Sans for body text. "
    "Two rules govern their use. Eleven points is the floor for any text on mobile, "
    "because the application is read on a phone held at arm’s length in sunlight and "
    "nothing smaller survives that. Every heading is set at a line height of at least "
    "1.3 times its size, because neither Playfair Display nor DM Sans carries a "
    "Devanagari glyph: Hindi falls back to the system face, which stacks matras above "
    "and below the shirorekha and needs more vertical room than the Latin it replaces. "
    "A heading set tighter looks correct in English and clips in Hindi.",
)
para(
    "The two identity colours are deliberately distinct. The bronze fills — buttons, "
    "gradients, the header field — while the saffron marks what asks to be noticed: an "
    "icon, a link, the active chip, a tourist-spot pin. Marker colours sit outside the "
    "palette altogether, because a marker’s colour is how a visitor tells a hostel from "
    "a temple at a glance on a crowded map, and that requires hues far apart from one "
    "another rather than nine shades of one.",
)
para(
    "The style rules are consistent across both: generous corner radii, soft shadows "
    "rather than hard borders, pill-shaped category tags with tinted backgrounds, and "
    "line icons from the Lucide family rather than emoji.",
)

h2("5.6  Key Design Decisions")
make_table(
    ["Decision", "Alternative rejected", "Reason"],
    [
        ("No application server",
         "Express or FastAPI between client and database",
         "Would duplicate authorisation, need paid hosting, and add no capability "
         "SQL does not already provide."),
        ("Authorisation from an admins table",
         "A role flag in the user’s JWT metadata",
         "user_metadata is writable by the user it belongs to. A signed-in user could "
         "have made themselves an administrator."),
        ("Paths stored as JSON line strings",
         "PostGIS geometry types",
         "All geometry work happens on the phone; nothing is queried spatially. jsonb "
         "keeps the schema runnable on any PostgreSQL with no extension."),
        ("Lines, not nodes and edges",
         "An explicit node/edge editor in the dashboard",
         "Staff draw lines that overlap at junctions; the application infers the graph "
         "by joining endpoints within 6 metres. Asking a non-technical user to place "
         "nodes would make the tool unusable."),
        ("Compression in the browser",
         "Server-side or edge image processing",
         "No server exists, and the free storage tier is 1 GB. Re-encoding also strips "
         "EXIF, removing GPS data from staff photographs as a side effect."),
        ("On-device text-to-speech",
         "Recorded audio files in storage",
         "No files to record, store, version or download; a new language is a text "
         "field. Also works offline."),
        ("Stable English keys for facilities",
         "Storing the displayed label",
         "A stored label cannot be translated and breaks the moment it is reworded. "
         "The key drinking_water renders in either language."),
        ("Aggregation in SQL",
         "Aggregating events in the browser",
         "Event tables grow without bound. Ten rows are returned where tens of "
         "thousands would otherwise be downloaded."),
        ("Global rate cap on event inserts",
         "Per-IP rate limiting",
         "Per-IP limiting requires storing something that identifies the caller, which "
         "would destroy the anonymity of the analytics. Analysed in §7.6."),
    ],
    [4.2, 4.4, 8.0],
    caption="Table 5.3 — Key design decisions and the alternatives rejected",
)
chapter_gap()


# ===========================================================================
#  6. DATABASE DESIGN
# ===========================================================================

h1("6.  Database Design")

para(
    "The database is a single PostgreSQL instance hosted by Supabase. The complete "
    "schema is held in one file, supabase/schema.sql, which is the single source of "
    "truth for the structure; five numbered migration files record the changes made "
    "after the schema was first applied. Every statement in both is guarded with "
    "IF NOT EXISTS or DROP … IF EXISTS, so the whole file can be re-run against a "
    "live database without destroying data — a property that matters because the "
    "person running it is a student in a browser, not a deployment pipeline.",
)

h2("6.1  Entity Relationship Diagram")
figure("fig-er.png", "Figure 6.1 — Database schema and relationships")

para(
    "The schema divides into three groups, and the division is deliberate because each "
    "group has different security and growth characteristics.",
)
rich([("Content tables ", True),
      ("— buildings, tourist_spots, photo_spots, campus_paths — hold what staff "
       "publish. They are read by everyone and written only by administrators. They "
       "grow in proportion to the campus, which is to say they stop growing.", False)])
rich([("Event tables ", True),
      ("— visitor_checkins, building_views — hold what visitors do. They accept "
       "anonymous inserts and can be read only by administrators. They grow without "
       "bound, which is why they are the only tables with a rate cap and the only ones "
       "whose aggregation is pushed into SQL.", False)])
rich([("Identity tables ", True),
      ("— admins, and Supabase’s own auth.users — answer the question “who is allowed "
       "to write?” They are discussed in Chapter 7.", False)])

h2("6.2  Data Dictionary: buildings")
para(
    "The central table. It began with the 24 columns of the original specification and "
    "grew to 36 through two migrations as the information a visitor actually wants "
    "became clearer. Columns are grouped here by purpose rather than listed in "
    "declaration order.",
)
make_table(
    ["Column", "Type", "Notes"],
    [
        ("id", "uuid, primary key", "gen_random_uuid() default"),
        ("slug", "text, unique, not null", "Printed inside every QR code — "
         "'chaitanya-bhawan'. Changing one invalidates a physical sign."),
        ("name / name_hi", "text", "Display name in each language"),
        ("category", "text, not null", "academic | hostel | temple | admin | sports | "
         "facility — determines the marker colour"),
        ("short_desc / short_desc_hi", "text", "One line, shown on the map card"),
        ("description / description_hi", "text", "Full text; this is what the audio "
         "guide reads aloud"),
        ("latitude, longitude", "double precision, not null", "Set by clicking the map "
         "in the dashboard, never typed"),
        ("floor_count", "int", "Number of storeys"),
        ("capacity / capacity_hi", "text", "Free text — '400 students', not a number"),
        ("opens_at, closes_at", "time", "Drives the “Open now” badge"),
        ("closed_on", "text[]", "Weekday keys: sun mon tue … sat"),
        ("entry_rule", "text, checked", "open | permission | residents — constrained by "
         "a CHECK so an invalid value cannot be stored"),
        ("contact, email, website_url", "text", "Office contact details"),
        ("in_charge / in_charge_hi", "text", "Head, warden or in-charge"),
        ("departments / departments_hi", "text[]", "Paired by position, so a shorter "
         "Hindi list leaves the last rows untranslated rather than shifting every "
         "translation up by one"),
        ("facilities", "text[]", "Stable English keys — drinking_water, lift, ramp, "
         "wifi … — rendered in either language by the applications"),
        ("floor_guide", "jsonb, checked array", "[{floor, use, floor_hi, use_hi}, …] — "
         "the substitute for indoor navigation"),
        ("landmark / landmark_hi", "text", "'behind the Gayatri temple'"),
        ("nearest_gate / nearest_gate_hi", "text", "Which gate to enter by"),
        ("established_year", "int, checked", "Constrained between 1800 and next year"),
        ("alt_names", "text[]", "Matched by search but never displayed, so Hindi "
         "aliases belong in the same list"),
        ("photos", "text[]", "Public storage URLs, in display order"),
        ("cover_photo", "text", "The hero image"),
        ("video_url, panorama_url", "text", "A YouTube link; a 360° equirectangular "
         "JPEG in storage"),
        ("is_accessible", "boolean", "A step-free route to the building exists"),
        ("is_active", "boolean", "False hides the row from every visitor while leaving "
         "it editable — this is what makes the public read policy safe"),
        ("created_at, updated_at", "timestamptz", "updated_at is maintained by a "
         "trigger, not by the application"),
    ],
    [4.4, 3.4, 8.8],
    caption="Table 6.1 — Data dictionary: buildings",
    size=8.5,
)

h2("6.3  Data Dictionary: tourist_spots and photo_spots")
para(
    "tourist_spots mirrors buildings for the fields a heritage visitor shares, and "
    "replaces the institutional fields with cultural ones. Each has a Hindi "
    "counterpart.",
)
make_table(
    ["Column", "Type", "Notes"],
    [
        ("slug, name / name_hi, category", "text", "category is temple | heritage | "
         "garden | research"),
        ("short_desc, description (+ _hi)", "text", "As for buildings"),
        ("spiritual_significance (+ _hi)", "text", "Why the place matters"),
        ("historical_period (+ _hi)", "text", "Era or date of construction"),
        ("best_visit_time (+ _hi)", "text", "'Early morning aarti'"),
        ("dress_code (+ _hi)", "text", "Practical rule a visitor needs before setting out"),
        ("photography_allowed", "boolean", "Surfaced on the list page, not only in the "
         "detail — it is the rule most likely to be wrong on a printed sign"),
        ("latitude, longitude, photos, cover_photo, panorama_url, is_active", "—",
         "As for buildings"),
    ],
    [5.0, 2.6, 9.0],
    caption="Table 6.2 — Data dictionary: tourist_spots",
    size=8.5,
)
para(
    "photo_spots is deliberately the simplest table in the schema: a name, a "
    "description, a best_time (‘Golden hour’, ‘Sunrise’), a coordinate, an array of "
    "sample photographs and an active flag — each with its Hindi counterpart where the "
    "field carries language. It has no category, and therefore no category colour; the "
    "applications render photography spots in violet, the one brand colour not already "
    "assigned to a marker type.",
)

h2("6.4  Event Tables")
para(
    "Both event tables were designed by asking what could be removed rather than what "
    "could be recorded. What remains is the minimum that still answers the "
    "department’s questions.",
)
code([
    "create table visitor_checkins (",
    "  id             uuid primary key default gen_random_uuid(),",
    "  gate           text default 'main',",
    "  checked_in_at  timestamptz default now()",
    ");",
    "",
    "create table building_views (",
    "  id           uuid primary key default gen_random_uuid(),",
    "  building_id  uuid references buildings(id) on delete cascade,",
    "  viewed_at    timestamptz default now()",
    ");",
])
para(
    "There is no device identifier, no session, no IP address and no user agent. A row "
    "records that somebody arrived, or that somebody opened a building — never who. "
    "The consequence is that no amount of access to this database, by anyone, can "
    "reconstruct an individual visitor’s movements, because the information was never "
    "written down. Chapter 14 examines what this costs in analytical power and why the "
    "trade was accepted.",
)

h2("6.5  Path Tables")
para(
    "The campus path network is held in two tables: one of published paths that the "
    "applications route over, and one of raw GPS traces awaiting review.",
)
code([
    "create table campus_paths (",
    "  id             uuid primary key default gen_random_uuid(),",
    "  name           text,                     -- 'Main gate to Chaitanya Bhawan'",
    "  points         jsonb not null,           -- [[lng,lat], [lng,lat], ...]",
    "  is_accessible  boolean default true,     -- step-free: no stairs or kerbs",
    "  is_lit         boolean default true,     -- lit after dark",
    "  is_active      boolean default true,",
    "  created_at, updated_at timestamptz",
    ");",
    "",
    "create table path_recordings (           -- traces walked in the field",
    "  id           uuid primary key default gen_random_uuid(),",
    "  points       jsonb not null,",
    "  recorded_at  timestamptz default now()",
    ");",
])
rich([("Why JSON rather than PostGIS.  ", True),
      ("PostgreSQL has a mature spatial extension, and a reviewer will reasonably ask "
       "why it is not used. The answer is that nothing in this system queries "
       "spatially. All geometry work — joining endpoints, finding the nearest node, "
       "measuring distance to a line segment, running the shortest path — happens on "
       "the phone, over data already cached there, precisely so that it works with no "
       "connection. PostGIS would add an extension dependency to a schema whose "
       "portability is a feature, in exchange for capability this design never calls "
       "on.", False)])

h2("6.6  Indexes")
para(
    "Indexes were added for the queries the applications actually run, not "
    "speculatively. The slug columns are already indexed by their UNIQUE constraints.",
)
make_table(
    ["Index", "Table and column", "Query it serves"],
    [
        ("buildings_category_idx", "buildings (category)", "Category filter on the "
         "list page and the map"),
        ("buildings_is_active_idx", "buildings (is_active)", "The public read policy "
         "itself, which filters on this column"),
        ("tourist_spots_category_idx", "tourist_spots (category)", "Tourist Mode filter"),
        ("tourist_spots_is_active_idx", "tourist_spots (is_active)", "Public read policy"),
        ("photo_spots_is_active_idx", "photo_spots (is_active)", "Public read policy"),
        ("building_views_building_id_idx", "building_views (building_id)",
         "Per-building aggregation for the popularity chart"),
        ("building_views_viewed_at_idx", "building_views (viewed_at desc)",
         "Date-range filter on the analytics page"),
        ("visitor_checkins_checked_in_at_idx", "visitor_checkins (checked_in_at desc)",
         "Trend and peak-hour aggregation, and the recent check-ins list"),
    ],
    [5.6, 4.6, 6.4],
    caption="Table 6.3 — Indexes and the queries they serve",
    size=8.5,
)

h2("6.7  Triggers, Views and Functions")
h3("6.7.1  Keeping updated_at honest")
para(
    "A default of now() fires only on INSERT. Without a trigger, the “Last updated” "
    "column on the buildings list would show the creation date forever. A single "
    "trigger function, attached before update on buildings and tourist_spots, "
    "maintains it. It is declared with an empty search_path so it cannot be hijacked "
    "by a shadowed function name — a practice applied to every function in the schema.",
)
h3("6.7.2  The building_view_counts view")
para(
    "A view aggregating views per building, declared with security_invoker = on. That "
    "clause is load-bearing rather than decorative: without it a view runs with its "
    "owner’s permissions and becomes a hole straight through row level security. The "
    "anonymous role has no SELECT policy on building_views, yet would have been able "
    "to read the counts anyway.",
)
h3("6.7.3  Analytics functions")
make_table(
    ["Function", "Returns", "Purpose"],
    [
        ("checkins_by_day(from, to)", "day, checkins", "The visitor trend chart"),
        ("checkins_by_hour(from, to)", "hour, checkins", "The peak-hours chart"),
        ("building_views_between(from, to)", "building, category, count (top 10)",
         "The building popularity chart"),
    ],
    [5.0, 4.6, 7.0],
    caption="Table 6.4 — Analytics functions",
)
note(
    "Two details in these functions that are easy to get wrong",
    ["Time zone. PostgreSQL stores timestamptz in UTC and would bucket by UTC days and "
     "hours. Haridwar is UTC+5:30, so a five o’clock morning aarti check-in would be "
     "counted at 23:30 on the previous day, making “peak hours” meaningless. Every "
     "bucket converts to Asia/Kolkata before grouping.",
     "security invoker. These functions run with the caller’s permissions, so row "
     "level security still applies and an anonymous caller receives nothing. A "
     "security definer function here would have published the entire analytics dataset "
     "to anyone holding the public key."],
    colour=TEAL, fill="EDF6F3",
)

h2("6.8  Migration History")
para(
    "The schema changed five times after first being applied. Each change is a "
    "numbered file that is additive and re-runnable, so the live database could be "
    "brought forward without being rebuilt.",
)
make_table(
    ["File", "Change", "Why"],
    [
        ("0001_building_details.sql", "Twelve columns added to buildings: facilities, "
         "departments, in_charge, email, website_url, landmark, nearest_gate, "
         "entry_rule, closed_on, floor_guide, established_year, alt_names",
         "The original schema described a building; visitors needed to know how to use "
         "one."),
        ("0002_hindi_fields.sql", "A Hindi counterpart for every displayed text column "
         "across all three content tables",
         "The interface already switched to Hindi, but the words coming out of the "
         "database stayed English — a Hindi reader got a Hindi page with English "
         "building names on it."),
        ("0003_authorisation_hardening.sql", "The admins table, the is_admin() "
         "function, and the replacement of using (true) with using (is_admin()) in 30 "
         "policies",
         "Any authenticated account could previously write to every table. Raised by "
         "the security audit; see §7.3."),
        ("0004_event_flood_guard.sql", "Trigger-enforced per-minute caps on inserts "
         "into the two event tables",
         "Anonymous insert is required for check-ins, but unbounded growth on a free "
         "tier eventually suspends the project. See §7.6."),
        ("0005_drop_sanskrit_narration.sql", "Removal of the description_sa column "
         "from buildings and tourist_spots",
         "The third narration language was withdrawn from scope; both columns were "
         "verified empty in every row before the migration was written."),
    ],
    [4.4, 6.4, 5.8],
    caption="Table 6.5 — Migration history",
    size=8.5,
)
chapter_gap()


# ===========================================================================
#  7. SECURITY DESIGN
# ===========================================================================

h1("7.  Security Design")

para(
    "Because there is no application server, every access rule in this system lives in "
    "the database. That makes the security design load-bearing rather than "
    "supplementary, and it is why the system was audited against its own threat model "
    "before deployment rather than after. This chapter documents the model, the "
    "controls and the findings.",
)

h2("7.1  Threat Model")
para(
    "The starting assumption is the correct one for a public mobile application: the "
    "attacker has the APK, has extracted the keys from it, and is issuing requests "
    "directly to the database API with no application in the way.",
)
make_table(
    ["Threat", "Why it is credible", "Control"],
    [
        ("Anonymous reader extracts the public key from the APK",
         "Trivial — it is a string in the bundle, and it is meant to be public",
         "Row level security limits the anonymous role to reading rows marked "
         "is_active and inserting into two event tables"),
        ("Anonymous writer edits or deletes campus content",
         "The same key reaches every table over the REST API",
         "No anonymous INSERT, UPDATE or DELETE policy exists on any content table"),
        ("Signed-in account writes to tables it should not",
         "A password may be guessed, shared or reused",
         "Authorisation is membership of the admins table, checked by is_admin() in "
         "every write policy — not merely being authenticated"),
        ("Stranger creates their own account",
         "Supabase offers public sign-up by default",
         "Sign-up disabled in the project settings, and separately an account not in "
         "admins can write nothing"),
        ("Event tables flooded to distort analytics or fill the tier",
         "Anonymous insert is required for the check-in feature to work",
         "Trigger-enforced per-minute ceilings on both tables (§7.6)"),
        ("Visitor movements reconstructed from the database",
         "Would be possible if a device identifier were stored",
         "None is stored. The data to do it does not exist"),
        ("Secrets committed to the public repository",
         "The most common single cause of real-world breaches",
         "Only .env.example is tracked; .env is ignored in every package; the audit "
         "in §7.8 scanned the history"),
        ("Database error text shown to a stranger",
         "The check-in screen is reachable by anyone scanning the gate board",
         "Failures carry a typed reason, not a database message (§7.7)"),
    ],
    [4.0, 5.6, 7.0],
    caption="Table 7.1 — Threat model and controls",
    size=8.5,
)

h2("7.2  Authentication")
para(
    "Staff authenticate to Supabase Auth with an email address and a password. The "
    "session is held by the Supabase client library, refreshed automatically, and "
    "every route in the dashboard other than the login page is wrapped in a guard that "
    "redirects to login when there is no session — remembering the page that was "
    "requested, so the redirect after signing in lands where the user intended to go.",
)
para(
    "Public sign-up is turned off in the project settings. Administrator accounts are "
    "created by hand in the Supabase dashboard. The mobile application never "
    "authenticates at all: it uses the anonymous role for everything, which is why a "
    "visitor never sees a login screen.",
)

h2("7.3  Authorisation: Who Counts as an Administrator")
para(
    "This is the most important change made during the project, and it was made in "
    "response to a finding rather than by original design. Every admin policy in the "
    "first version of the schema was written as:",
)
code(["create policy \"Admins update buildings\" on buildings",
      "  for update to authenticated",
      "  using (true);          -- any signed-in account, not any administrator"])
para(
    "That grants write access to any authenticated account. It is safe only for as "
    "long as the only accounts that exist are administrators — which is a property of "
    "a dashboard setting, not of the schema, and nothing in the schema could see it. "
    "If public sign-up were ever switched back on, a stranger could register and edit "
    "the campus.",
)
para("Migration 0003 replaced this with an explicit membership table:")
code([
    "create table admins (",
    "  user_id  uuid primary key references auth.users(id) on delete cascade,",
    "  email    text,",
    "  added_at timestamptz default now()",
    ");",
    "",
    "create or replace function is_admin() returns boolean",
    "language sql stable security definer set search_path = '' as $$",
    "  select exists (",
    "    select 1 from public.admins where user_id = (select auth.uid())",
    "  );",
    "$$;",
])
para(
    "Thirty policies were then rewritten from using (true) to using (is_admin()). "
    "Authorisation became a row somebody deliberately inserted, rather than a setting "
    "in a dashboard. Three details in those eleven lines are each deliberate:",
)
bullet(
    "the function must read the admins table regardless of the policy on that table. "
    "Without this, the lookup would be filtered by the very policy it is being used to "
    "evaluate, and every administrator would look like a stranger.",
    bold_lead="security definer.  ",
)
bullet(
    "an empty search path means the function cannot be hijacked by a table or function "
    "shadowing one of these names, which is why every reference is schema-qualified as "
    "public.admins.",
    bold_lead="set search_path = ''.  ",
)
bullet(
    "the admins table has exactly one policy — a SELECT for administrators. With no "
    "insert, update or delete policy, the admin list cannot be edited through the API "
    "at all; it can only be changed from the SQL editor, which runs as the table owner "
    "and bypasses row level security.",
    bold_lead="One policy only.  ",
)
note(
    "Why not a role claim in the token?",
    ["The obvious alternative is to mark administrators with a flag in the "
     "authentication token. Supabase exposes two places to put one: user_metadata, "
     "which the user it belongs to can write, and app_metadata, which they cannot.",
     "A flag in user_metadata would have let any signed-in user promote themselves to "
     "administrator with a single API call. app_metadata would be safe, but it is "
     "edited through the Supabase dashboard or an admin API rather than in SQL, which "
     "puts the authorisation rule somewhere schema.sql cannot see or version. A table "
     "keeps the rule in the same file as the policies that consult it."],
)

h2("7.4  Row Level Security Policy Matrix")
para(
    "Row level security is enabled on every table. Once enabled, a table denies "
    "everything by default and each policy adds back one narrow permission. Two roles "
    "matter: anon, used by the mobile application and anyone holding the public key, "
    "and authenticated, used by a signed-in member of staff.",
)
make_table(
    ["Table", "anon", "authenticated (in admins)", "authenticated (not in admins)"],
    [
        ("buildings", "SELECT where is_active", "SELECT, INSERT, UPDATE, DELETE", "Nothing"),
        ("tourist_spots", "SELECT where is_active", "SELECT, INSERT, UPDATE, DELETE", "Nothing"),
        ("photo_spots", "SELECT where is_active", "SELECT, INSERT, UPDATE, DELETE", "Nothing"),
        ("campus_paths", "SELECT where is_active", "SELECT, INSERT, UPDATE, DELETE", "Nothing"),
        ("visitor_checkins", "INSERT only", "SELECT, DELETE", "Nothing"),
        ("building_views", "INSERT only", "SELECT, DELETE", "Nothing"),
        ("path_recordings", "INSERT only", "SELECT, DELETE", "Nothing"),
        ("admins", "Nothing", "SELECT only", "Nothing"),
        ("storage.objects ('media')", "SELECT (read a file by URL)",
         "SELECT, INSERT, UPDATE, DELETE", "SELECT only"),
    ],
    [3.8, 4.0, 4.6, 4.2],
    caption="Table 7.2 — Row level security policy matrix",
    size=8.5,
)
para(
    "Two rows in this table deserve a note. The anonymous role can read only rows "
    "marked is_active, which is what makes it safe to work on an unfinished building "
    "in the dashboard: it is invisible to visitors until it is published. And the "
    "anonymous role can insert into the event tables but cannot read them back, edit "
    "them or delete them — it can contribute to the analytics and cannot see them.",
)

h2("7.5  Media Storage")
para(
    "All media lives in one Supabase Storage bucket named media, declared public so "
    "that any file can be read by its URL — which the mobile application requires with "
    "no login. Writing is a different matter. Three separate policies restrict INSERT, "
    "UPDATE and DELETE on objects in that bucket to a signed-in administrator, using "
    "the same is_admin() check as the tables. The bucket additionally constrains "
    "uploads to four image MIME types and a 10 MB ceiling, which is a backstop against "
    "a stray file rather than the norm — a compressed building photograph is around "
    "200 KB.",
)

h2("7.6  Flood Guard on the Event Tables")
para(
    "The anonymous role must be able to insert check-ins, or the gate QR code cannot "
    "work. That permission is also the system’s largest remaining exposure: anyone "
    "holding the public key can insert into the two event tables without limit. The "
    "one-hour cooldown in the mobile application is a value in the visitor’s own "
    "device storage — a courtesy to honest users, not a control. Clearing the "
    "application’s data resets it, and a request made directly to the API never "
    "consults it at all.",
)
para("Two consequences follow from an unchecked flood, of different severities:")
bullet("the footfall and popularity figures become fiction, which matters because "
       "those numbers are the project’s evidence that the system is used.")
bullet("these are the only two tables that grow without bound, so sustained inserts "
       "fill the free tier’s disk, at which point Supabase suspends the project and "
       "the campus application stops working for everybody.")
para(
    "Migration 0004 added a trigger to each table enforcing a ceiling on inserts per "
    "minute across the whole table — 120 check-ins and 600 building views, both far "
    "above any plausible genuine rate. The triggers are declared security definer "
    "deliberately: as security invoker, the anonymous role’s count(*) would be "
    "filtered by its own lack of a SELECT policy, return zero, and the guard would "
    "never fire.",
)
note(
    "Why the cap is global and not per visitor",
    ["Rate limiting per client requires something that identifies the client, and the "
     "only candidate available is the caller’s IP address. Storing one would undo the "
     "best privacy property this schema has — that visitor_checkins holds a gate and a "
     "timestamp and cannot be traced to a person even by whoever holds the database.",
     "The trade-off, stated plainly: somebody flooding the table can push it past the "
     "ceiling and make honest check-ins fail while they keep it up. That is a nuisance "
     "affecting an optional feature. Unbounded growth takes the whole system down and "
     "cannot be undone. The design trades the second for the first."],
    colour=CLAY, fill="FBF0EE",
)

h2("7.7  Secrets and Configuration")
para(
    "No credential is committed to the repository. Each package tracks a .env.example "
    "listing every variable with a comment explaining where to obtain it, while the "
    ".env holding real values is ignored by git in every package.",
)
make_table(
    ["Value", "Where it lives", "Exposure and why that is acceptable"],
    [
        ("Supabase project URL", ".env (both apps), EAS environment",
         "Public. It identifies the project, nothing more."),
        ("Supabase anon key", ".env (both apps), EAS environment",
         "Public by design — it ships inside the APK and the dashboard bundle. It "
         "grants exactly what the anon policies allow and nothing else."),
        ("Supabase service_role key", "Never used anywhere in this project",
         "This key bypasses row level security entirely. It has no place in a client "
         "application and is not present in either codebase."),
        ("Mapbox token (dashboard)", ".env, Vercel environment",
         "Public in the bundle, and therefore restricted by URL to the dashboard’s own "
         "domain in the Mapbox account."),
        ("Mapbox token (mobile)", ".env, EAS environment",
         "Public in the APK and must be unrestricted — a native application sends no "
         "Referer header, so a URL-restricted token would break navigation on every "
         "phone. Scoped to public styles and directions only."),
        ("Admin passwords", "Supabase Auth only",
         "Never in the repository, never in either application."),
        ("Android signing keystore", "Managed by EAS",
         "Must be backed up: it is the upload key for any future Play Store release."),
    ],
    [3.6, 4.4, 8.6],
    caption="Table 7.3 — Configuration values and their exposure",
    size=8.5,
)
para(
    "One related fix belongs here. Failures from the check-in path previously printed "
    "whatever the database returned onto the screen, and for a PostgreSQL error that "
    "means table and column names — on the one screen a stranger is guaranteed to "
    "reach by scanning the gate board. The client now raises a typed error carrying a "
    "reason of ‘busy’ or ‘unreachable’, which the screen translates into either "
    "language without quoting the database. For the same reason, the mobile error "
    "boundary shows a raw message only in development builds.",
)


# ===========================================================================
#  8. ADMIN DASHBOARD
# ===========================================================================

h1("8.  Admin Dashboard — Implementation")

para(
    "The dashboard was built first, and deliberately so: the mobile application could "
    "not be meaningfully built or tested until real DSVV building data existed in the "
    "database, and real data could not be entered until there was something to enter "
    "it with. It is a React 19 single-page application built with Vite, styled with "
    "Tailwind CSS 4, and deployed as static files on Vercel.",
)
note(
    "Where to paste the dashboard screenshots",
    ["Every screenshot in this chapter is a browser window at a desktop width. Capture "
     "them signed in, with real campus data on screen rather than an empty state, and "
     "crop to the browser viewport — the address bar is not needed. Insert each one "
     "at the full text width; the space reserved below already matches the height it "
     "will take, so the document does not grow as you fill it in. Each placeholder "
     "names exactly what should be visible in it, and Appendix D lists all of them "
     "on one page as a checklist."],
    colour=INDIGO, fill="F1F0F7",
)

h2("8.1  Application Shell, Routing and Shared Behaviour")
para(
    "All routes other than the login page and the printable QR sheet sit inside a "
    "protected layout: a route guard that checks the Supabase session and redirects to "
    "login when there is none, wrapped around a shell with a sidebar and header. Seven "
    "destinations appear in the sidebar — Dashboard, Buildings, Tourist spots, Photo "
    "spots, Campus paths, QR Centre and Analytics.",
)
para("Four behaviours were made consistent across every page, because inconsistency in "
     "any one of them is what makes an internal tool feel unfinished:")
bullet("loading states are skeletons shaped like the content that is arriving, not "
       "spinners. The dashboard’s chart skeleton uses descending bar widths so it "
       "reads as a chart rather than as a list.")
bullet("empty states say what to do next and link to the place to do it, rather than "
       "reporting that a list is empty.")
bullet("every destructive action is confirmed in a dialog naming the record.")
bullet("every save reports its outcome in a toast, and every failure says what failed.")

h2("8.2  Login")
para(
    "Email and password against Supabase Auth. When the route guard redirects an "
    "unauthenticated user, it records the page they asked for, so signing in returns "
    "them there instead of dropping them on the dashboard home.",
)
screenshot_wide("8.1", "Login page",
                "The sign-in card with the DSVV GPS logo, email and password fields.",
                "Admin dashboard — staff sign-in", height_cm=6.8)

h2("8.3  Dashboard Home")
para(
    "The landing page answers, in one screen, whether the system is populated and "
    "whether it is being used. Four statistic cards give total buildings, total "
    "tourist spots, visitors today and check-ins this week. Below them, a bar chart of "
    "the ten most-viewed buildings, and a list of recent check-ins.",
)
screenshot_wide("8.2", "Dashboard home",
                "The four statistic cards, the most-viewed buildings chart and the "
                "recent check-ins list, all populated.",
                "Admin dashboard — campus overview and visitor statistics")

h2("8.4  Buildings List")
para(
    "A searchable, filterable table of every building: name, category tag in the "
    "category’s own colour, active status, date last updated, and an edit action. "
    "Search matches name and alternative names; the category filter mirrors the map "
    "filter in the mobile application so the two agree.",
)
screenshot_wide("8.3", "Buildings list",
                "The buildings table with several rows, the search box and the "
                "category filter visible.",
                "Admin dashboard — buildings list with search and category filter")

h2("8.5  Building Form")
para(
    "The largest single component in the dashboard at 973 lines, and the one that "
    "carries most of the project’s usability requirement. It covers all 36 columns of "
    "the buildings table, organised so that a member of staff can fill in the "
    "essentials and stop, or continue into the detail.",
)

h3("8.5.1  Coordinates by map click")
para(
    "The specification was explicit that coordinates must never be typed, and this is "
    "the component that honours it. A Mapbox map is shown with satellite imagery "
    "available; clicking drops a pin, dragging moves it, and the latitude and "
    "longitude fields fill themselves in. Mapbox GL is around 1.5 MB — larger than the "
    "rest of the dashboard combined — so it is loaded as a separate chunk: the "
    "administrator can begin typing the name and description immediately while the map "
    "engine arrives in the background.",
)
screenshot_wide("8.4", "Building form — map pin placement",
                "The form’s map section with a pin dropped on a building and the "
                "coordinate fields filled in below it.",
                "Admin dashboard — coordinates are set by clicking the map, never typed")

h3("8.5.2  Photographs")
para(
    "Photographs are added by dragging files into the browser. Each is compressed "
    "before upload (§8.11), uploaded to Supabase Storage, and shown as a thumbnail. "
    "Thumbnails can be reordered, any one can be made the cover image, and a separate "
    "cropper lets the cover be framed for the hero area of the mobile detail screen.",
)
screenshot_wide("8.5", "Photo uploader",
                "The drag-and-drop area with several uploaded thumbnails, one marked "
                "as the cover photo.",
                "Admin dashboard — drag-and-drop photo upload with cover selection")

h3("8.5.3  Bilingual text and audio preview")
para(
    "Every text field a visitor will read appears as a pair. Short fields use a "
    "side-by-side bilingual input; the long narration uses a tabbed editor with an "
    "English and a Hindi tab. Beside the narration is a “Preview audio” button that "
    "speaks the text through the browser’s own speech synthesis, so the administrator "
    "hears how the narration will sound before saving it. Where the computer has no "
    "voice installed for that language the component says so rather than silently "
    "reading Hindi in an English accent.",
)
screenshot_wide("8.6", "Narration editor",
                "The English/Hindi description tabs with Hindi text entered and the "
                "Preview audio button visible.",
                "Admin dashboard — bilingual narration editor with speech preview",
                height_cm=7.2)

h3("8.5.4  Structured fields")
para(
    "The remaining fields are given editors matched to their shape rather than left as "
    "free text: a category picker showing each category’s marker colour beside its "
    "name; a checkbox group of the ten facility keys, each with its icon; a paired "
    "list editor for departments, which keeps the English and Hindi arrays aligned by "
    "position; a tag input for alternative names; a floor guide editor producing the "
    "JSON array that replaces indoor navigation; and time pickers for opening hours "
    "with a weekday selector for closures.",
)

h2("8.6  Tourist Spots")
para(
    "The same pattern as buildings, with the institutional fields replaced by the "
    "heritage ones: spiritual significance, historical period, best visiting time, "
    "dress code and whether photography is allowed. Photography permission is surfaced "
    "on the list page rather than only inside the record, because it is the field most "
    "likely to be wrong on a printed sign and the one a visitor is most likely to be "
    "turned away over.",
)
screenshot_wide("8.7", "Tourist spots list",
                "The tourist spots table showing the category tag and the photography "
                "permission column.",
                "Admin dashboard — tourist spots, with photography rules visible in the list",
                height_cm=6.8)

h2("8.7  Photography Spots")
para(
    "The simplest form in the dashboard: a name, a description, a best time, a "
    "coordinate and sample photographs, each with its Hindi counterpart. The best-time "
    "field offers suggestions — ‘Golden hour’, ‘Sunrise’, ‘Sunset’ — rather than a "
    "fixed list, because the column is free text and staff will have phrasing of their "
    "own; the suggestions exist so the common answers stay consistent instead of "
    "becoming three different spellings of the same thing.",
)

h2("8.8  QR Centre")
para(
    "Every building and tourist spot is listed with a rendered QR code encoding its "
    "deep link — dsvvgps://building/chaitanya-bhawan — plus one fixed code for the "
    "main gate check-in. Each can be downloaded as a PNG at a resolution large enough "
    "to print at A4 without the code going soft, since a QR that fails to scan on a "
    "gate board is a wasted print run.",
)
screenshot_wide("8.8", "QR Centre",
                "The grid of generated QR codes with the main gate check-in code and "
                "several building codes, showing the download buttons.",
                "Admin dashboard — QR Centre, one code per place plus the gate check-in")

para(
    "Selecting codes and choosing “Print sheet” opens a separate route laid out for "
    "paper: six codes to an A4 page, each on a sign card with a brand header bar, "
    "the building name, the code, the instruction “Scan for information & audio "
    "guide”, and an accent DSVV GPS footer. That route sits deliberately outside the "
    "application shell — no sidebar, no header — and its toolbar is hidden when "
    "printing, so Ctrl+P produces only the sheets.",
)
screenshot_wide("8.9", "Printable signage sheet",
                "The print layout showing six sign cards on one A4 page, ideally in "
                "the browser’s print preview.",
                "Admin dashboard — printable campus signage, six codes per A4 sheet")

h2("8.9  Campus Paths")
para(
    "The tool that makes the routing engine possible. Satellite imagery is shown for "
    "the campus, and paths are drawn as lines by clicking along them. Each line can be "
    "named, marked step-free or not, marked lit or not, and activated or deactivated.",
)
para(
    "The editor is deliberately line-based rather than node-and-edge. Whoever maps the "
    "campus draws lines that overlap where paths meet, and the mobile application "
    "works out the graph afterwards by joining endpoints that nearly touch (§10.3). "
    "Asking a non-technical member of staff to place nodes and connect edges by hand "
    "would have made the tool unusable, and it is the tool nobody will use that leaves "
    "the network unmapped.",
)
para(
    "The same page lists GPS traces submitted from the field by the mobile recorder, "
    "newest first, so a walked route can be reviewed on the imagery and published as a "
    "path or discarded.",
)
screenshot_wide("8.10", "Campus paths editor",
                "The satellite view with several drawn footpaths visible, and the path "
                "list beside it showing the step-free and lit flags.",
                "Admin dashboard — drawing the campus footpath network on satellite imagery")

h2("8.10  Analytics")
para(
    "A selectable date range drives four statistic cards — total check-ins, daily "
    "average, busiest day and peak hour — and three charts: gate check-ins per day, "
    "arrivals by hour of the day, and the ten most-viewed buildings in the period. "
    "Every figure comes from one of the three SQL functions in §6.7, so the page "
    "downloads tens of rows rather than the entire event history.",
)
para(
    "The trend chart shows every day in the range, including days with no arrivals, so "
    "a quiet week appears as a flat line rather than as missing data — an absent point "
    "and a zero point mean different things, and a chart that draws them the same way "
    "misleads.",
)
screenshot_wide("8.11", "Analytics",
                "The analytics page with the range selector, the four statistic cards "
                "and at least the visitor trend and peak-hours charts.",
                "Admin dashboard — visitor analytics over a selectable period")

h2("8.11  The Image Pipeline")
para(
    "Every photograph is processed in the administrator’s own browser before a byte "
    "reaches the server. The file is drawn to a canvas at a reduced size and "
    "re-encoded as WebP; a 400-pixel thumbnail is produced alongside the 1600-pixel "
    "display image. A typical camera photograph of 4–8 MB becomes roughly 200 KB.",
)
figure("fig-pipeline.png", "Figure 8.12 — Image upload pipeline")
para(
    "There is one deliberate exception. 360° panoramas are encoded as JPEG rather than "
    "WebP, and it is the only asset that differs. A panorama becomes an OpenGL texture "
    "in the mobile viewer rather than being displayed in an ordinary image view, and "
    "the mobile GPU texture path does not decode WebP: it reports success and yields a "
    "blank texture, which renders as a black 360° view with no error reported "
    "anywhere. Everything else stays WebP, where the saving matters against the 5 GB "
    "monthly egress allowance and no GPU is involved.",
)
chapter_gap()


# ===========================================================================
#  9. MOBILE APPLICATION
# ===========================================================================

h1("9.  Mobile Application — Implementation")

para(
    "The visitor-facing application: React Native with Expo, written in TypeScript, "
    "using file-based routing through Expo Router. It reads the same database the "
    "dashboard writes to, using the anonymous role, and never asks the visitor to "
    "sign in or create anything.",
)
note(
    "Where to paste the mobile screenshots",
    ["These are portrait captures from an Android phone (volume-down and power "
     "together). Take them on a device with campus data loaded and location permission "
     "granted, so the screens show real content rather than empty states or permission "
     "prompts. Two placeholders sit side by side on the page. Insert each screenshot "
     "into its cell and set its width to about 4.8 cm — at the aspect ratio Android "
     "uses that gives the height already reserved, so the document does not grow as "
     "you fill it in. Appendix D lists all eighteen as a checklist."],
    colour=INDIGO, fill="F1F0F7",
)

h2("9.1  Navigation Structure")
para(
    "Five tabs hold the places a visitor can be — Home, Map, Buildings, Tourist and "
    "Scan — with detail, navigation, check-in, offline, about, AR and path-recording "
    "screens pushed on top as a stack.",
)
para(
    "Home opens first rather than the map. The map alone answers “where is "
    "everything?” but not “what can this application do?”, and somebody standing at "
    "the main gate needs the second question answered before the first. Places sits "
    "beside Map rather than inside it for a similar reason: a visitor who knows the "
    "name of where they are going should not have to find it on a map first, and one "
    "who does not know the name needs the map. They are different tasks, not two views "
    "of one.",
)
para(
    "Five destinations carry tabs — Discover, Places, Map, Saved and More — and two "
    "screens are routed without one. Heritage and the QR scanner are things a visitor "
    "does once or twice on a walk rather than places they return to, and five labels "
    "is already the most a phone can set legibly in two languages. Both are reachable "
    "from the quick actions on Discover and from More; the scanner also has a "
    "permanent button in the shared header. Places and Saved are the same screen: "
    "`PlacesScreen` takes a single `savedOnly` flag and supplies search, category "
    "chips, sorting, the empty and error states and pull-to-refresh to both, which is "
    "why each route file is five lines long.",
)
make_table(
    ["Route", "Screen", "Lines"],
    [
        ("(tabs)/index", "Discover — photographic hero, search, quick actions, features", "496"),
        ("(tabs)/buildings", "Places — every building and spot (wraps PlacesScreen)", "5"),
        ("(tabs)/map", "Campus map with markers, filters, search and place sheet", "704"),
        ("(tabs)/saved", "Saved — the visitor's bookmarks (wraps PlacesScreen)", "5"),
        ("(tabs)/more", "More — appearance, language, offline, scan, heritage, about", "194"),
        ("(tabs)/tourist", "Heritage list (routed, not tabbed)", "362"),
        ("(tabs)/scan", "QR scanner (routed, not tabbed)", "375"),
        ("building/[slug]", "Building detail", "—"),
        ("spot/[slug]", "Tourist spot detail", "—"),
        ("navigate", "Turn-by-turn walking navigation", "1,215"),
        ("ar", "Augmented-reality bearing view", "309"),
        ("offline", "Offline data and map downloads", "261"),
        ("checkin", "Gate check-in", "159"),
        ("onboarding", "First-launch introduction", "176"),
        ("record-path", "GPS path recorder (staff, QR-only)", "342"),
        ("about", "Credits and university information", "266"),
    ],
    [4.2, 9.8, 2.6],
    caption="Table 9.1 — Screens of the mobile application",
    size=8.5,
)

h2("9.2  Onboarding and Home")
para(
    "The onboarding sequence is shown once, on first launch, and is skippable from the "
    "first card — a visitor already standing at the gate wants the map, not a tour of "
    "the application. Home then greets by time of day, offers one tap to each of the "
    "main tasks, lists the nearest places once location is available, and shows the "
    "campus counted, so the application looks alive before the visitor has moved.",
)
screenshot_pair([
    ("9.1", "Onboarding", "First card of the introduction, with the skip control visible.",
     "First launch — onboarding, skippable from the first card"),
    ("9.2", "Home", "The greeting, the quick actions and the nearest-places list.",
     "Home — one tap to every task, nearest places already worked out"),
])

h2("9.3  Campus Map")
para(
    "The map is the centre of the application. Every active building, tourist spot and "
    "photography spot is drawn as a marker in its category colour, matching the "
    "dashboard and the printed signage. A filter row switches between all places, the "
    "three largest building categories, tourist spots and photography spots. Search "
    "matches names, alternative names and categories in either language.",
)
para(
    "Tapping a marker raises a bottom sheet with the place’s cover photograph, "
    "category, short description and distance, and the actions to open the full detail "
    "page or to walk there. The visitor’s own position is shown once location "
    "permission is granted, and the campus footpath network can be overlaid.",
)
screenshot_pair([
    ("9.3", "Campus map", "The map with category-coloured markers across the campus.",
     "Campus map — every active place, coloured by category"),
    ("9.4", "Place sheet", "A marker tapped, showing the bottom sheet with the photo, "
     "distance and actions.",
     "Campus map — the bottom sheet raised for a selected place"),
])

h2("9.4  Buildings and Tourist Mode")
para(
    "The buildings tab is the whole campus as a scrollable list, sorted by distance "
    "once location is available. Distance sorting is the default because a visitor "
    "standing on campus almost always wants the nearest match, and alphabetical order "
    "is useless when you do not know what anything is called.",
)
para(
    "Tourist Mode is the same idea for the heritage side of the campus, listing "
    "temples, gardens, research centres and heritage sites with their own fields.",
)
screenshot_pair([
    ("9.5", "Buildings list", "The list of buildings with category tags and distances.",
     "Buildings — the whole campus, nearest first"),
    ("9.6", "Tourist Mode", "The tourist spots list with its category tags.",
     "Tourist Mode — heritage and spiritual sites"),
])

h2("9.5  Place Detail")
para(
    "The detail screen opens with a parallax hero image over the place’s name and "
    "category, followed by quick facts — open or closed now, entry rule, distance, "
    "accessibility — then the description, the facilities present as icons, the "
    "departments housed there, the floor guide, the landmark and nearest gate, the "
    "contact details, and the photo gallery. An action bar offers walking directions, "
    "the AR view, the audio guide and, where one exists, the 360° panorama.",
)
para(
    "Opening this screen is what records a building_views row — one anonymous event "
    "carrying the building and the time, and nothing about the visitor.",
)
screenshot_pair([
    ("9.7", "Building detail — top", "The hero image with the name, category and the "
     "quick facts row.", "Building detail — hero, quick facts and actions"),
    ("9.8", "Building detail — body", "Scrolled down to show facilities, floor guide "
     "or departments.", "Building detail — facilities, floor guide and contacts"),
])

h2("9.6  Audio Guide")
para(
    "The audio guide reads the description aloud using the phone’s own text-to-speech "
    "engine. A language tab appears for each language that actually has a script "
    "written — a language with no text is omitted rather than shown disabled, because "
    "a tab that does nothing when tapped is worse than a tab that is not there. "
    "Playback is controlled with play, pause and stop, an animated waveform shows that "
    "speech is running, and the guide starts by itself when a place is opened from a "
    "QR scan. The mechanism is described in Chapter 11.",
)
screenshot_pair([
    ("9.9", "Audio guide", "The audio guide expanded and speaking, with the waveform "
     "animation and the language tabs.",
     "Audio guide — on-device narration with a language tab per available script"),
    ("9.10", "360° panorama", "The panorama viewer open on a place that has one.",
     "360° panorama viewer, rendered through a WebGL fragment shader"),
])

h2("9.7  QR Scanner and Gate Check-in")
para(
    "The scanner shows the camera with corner brackets and an accent line sweeping "
    "between them. The moving line is not decoration: a static square reads as a "
    "graphic and people hold the phone still waiting for something to happen, whereas "
    "a line that keeps moving says the camera is looking.",
)
para(
    "A scanned code is parsed against a strict pattern. A code that is not a DSVV code "
    "produces a clear message rather than navigation to a screen that will not load. A "
    "building or spot code opens that place; the gate code opens the check-in screen, "
    "which records an anonymous arrival and then gets out of the way — a visitor "
    "standing at the gate wants the map, not a form.",
)
screenshot_pair([
    ("9.11", "QR scanner", "The camera view with the corner brackets and the sweeping "
     "scan line.", "QR scanner — reading a campus signboard"),
    ("9.12", "Gate check-in", "The check-in screen after a successful scan.",
     "Gate check-in — an anonymous arrival recorded, then straight to the map"),
])

h2("9.8  Walking Navigation")
para(
    "The navigation screen is the largest in the application at 1,218 lines. It shows "
    "the route on the map, a maneuver banner with the current instruction and the "
    "distance to it, the remaining distance and estimated time, and a smoothly "
    "interpolated position marker. Instructions are spoken in the interface language. "
    "The screen keeps the display awake while navigating, detects leaving the route "
    "and re-plans, and reports honestly when the GPS fix is too vague to navigate on "
    "rather than guessing. The routing behind it is the subject of Chapter 10.",
)
screenshot_pair([
    ("9.13", "Turn-by-turn navigation", "Navigation running, showing the maneuver "
     "banner, the route line and the remaining distance.",
     "Turn-by-turn navigation along the campus footpath network"),
    ("9.14", "AR guide", "The camera view with the bearing arrow and distance to the "
     "destination.", "Augmented-reality view — bearing and distance through the camera"),
])
para(
    "The AR view is deliberately modest about what it claims. It uses the camera, the "
    "GPS and the magnetometer to point an arrow at the destination and state the "
    "distance; it does not attempt to anchor labels to buildings, which would require "
    "ARCore and a device whitelist. Within twenty metres the arrow stops being useful "
    "and the screen says so instead of spinning.",
)

h2("9.9  Offline, Settings and Appearance")
para(
    "The offline screen shows what campus data is cached and when it was last "
    "refreshed, and offers to download the map tiles for the campus. The about screen "
    "carries the language switch, the appearance switch, the project credits and the "
    "cache controls. Chapter 12 covers what offline operation actually guarantees.",
)
screenshot_pair([
    ("9.15", "Offline downloads", "The offline screen with the map download control "
     "and the cache status.", "Offline — campus data cached and map tiles downloadable"),
    ("9.16", "Settings and about", "The about screen showing the language row and the "
     "appearance toggle.", "Settings — language, appearance and cache controls"),
])
para(
    "One row on that screen is deliberately not translated. The language row reads "
    "“भाषा · Language” in both languages at once, because it is the one control a "
    "visitor may need to find while the application is in a language they cannot read. "
    "Passing it through the translation table rendered it as “Language · Language” in "
    "English, which defeated the purpose.",
)
para(
    "The application carries a complete dark theme rather than an inverted one. Both "
    "palettes are defined behind a single set of token names, so every screen is "
    "written once and works in both; no component may hard-code a colour, since a "
    "literal hex value is a colour that works in exactly one mode.",
)
screenshot_pair([
    ("9.17", "Dark mode — map", "The campus map in dark mode.",
     "Dark theme — the map in the dark palette"),
    ("9.18", "Dark mode — detail", "A building detail screen in dark mode.",
     "Dark theme — a detail screen, written once and rendered in both palettes"),
])
chapter_gap()


# ===========================================================================
#  10. ROUTING ENGINE
# ===========================================================================

h1("10.  The Campus Path Network and Routing Engine")

para(
    "This chapter documents the central technical contribution of the project: a "
    "complete pedestrian routing system for a campus whose footpaths appear in no "
    "public dataset, running entirely on the visitor’s phone.",
)

h2("10.1  Why the System Has Its Own Routing Engine")
para(
    "The justification is the survey in §2.2, and it bears restating in one sentence: "
    "within 700 metres of the campus centre OpenStreetMap holds 129 mapped ways and "
    "not one footpath, so a commercial walking route between two campus buildings "
    "leaves the campus, follows the public road and returns — 1.67 kilometres measured "
    "for a journey of roughly 500 metres. Since commercial routers are correct given "
    "the data they have, the only fix is to supply better data and route over it "
    "ourselves.",
)

h2("10.2  Capturing the Network")
para(
    "There are two ways to get a path into the system, because neither works "
    "everywhere on this campus.",
)
rich([("Tracing on satellite imagery.  ", True),
      ("In the dashboard, a member of staff draws a line by clicking along a path "
       "visible in the imagery, names it, and marks whether it is step-free and "
       "whether it is lit. This is fast and accurate for open ground.", False)])
rich([("Walking the path.  ", True),
      ("Where tree canopy hides a path from above — which on this campus is common — a "
       "member of staff walks it with the mobile recorder running. It samples position "
       "continuously, discards any fix with an accuracy worse than 25 metres, and "
       "ignores movements under 3 metres so that GPS jitter is not recorded as walking. "
       "The filtering matters more here than it normally would: the whole reason to "
       "walk a path rather than trace it is that the trees hide it, and those same "
       "trees are what degrade the fix. A 40-metre fix would put a kerb through a "
       "building.", False)])
para(
    "A walked trace is submitted to path_recordings and appears in the dashboard for "
    "review, where it can be inspected over the imagery and published as a path or "
    "discarded. The recorder is reachable only by scanning a staff QR code — it is not "
    "linked from anywhere in the visitor interface, so the code printed in the "
    "dashboard is the only way in.",
)

h2("10.3  Building the Routing Graph")
para(
    "The stored geometry is a set of independent lines, which is not a routable "
    "structure. The phone compiles it into a graph at load time:",
)
numbered("Every vertex of every line becomes a candidate node.")
numbered("Vertices are keyed by their coordinate rounded to five decimal places — "
         "about a metre at this latitude — and vertices within 6 metres of one another "
         "are merged into a single node.")
numbered("Consecutive vertices along a line become a two-way edge, carrying the "
         "distance in metres and the step-free and lit flags of the line they came "
         "from.")
note(
    "Why the six-metre join radius exists",
    ["Somebody tracing on satellite imagery cannot click the same pixel twice. Lines "
     "that meet at a crossing therefore land a metre or two apart, and without the join "
     "the graph would be a pile of disconnected sticks — every path an island, and "
     "nothing would route at all.",
     "This is also what allows the dashboard to ask only for lines. Junctions form "
     "themselves wherever lines were drawn to touch, so no member of staff ever places "
     "a node or connects an edge."],
)

h2("10.4  Shortest Path")
para(
    "Routing is Dijkstra’s algorithm over that graph, with edge weight equal to the "
    "length of the segment in metres. The endpoints are attached by finding the node "
    "nearest to the origin and the node nearest to the destination.",
)
para(
    "The implementation uses a linear scan to select the next node rather than a "
    "priority queue. This is a deliberate choice and is worth defending: the campus "
    "graph is a few hundred nodes, at which size the scan costs microseconds. A binary "
    "heap would be asymptotically better and would be more code to get wrong, on a "
    "code path that has to be correct on a phone with no network. If the network grew "
    "by an order of magnitude the queue would be the right change; at this size it "
    "would be optimisation without a measurement behind it.",
)
para(
    "Accessibility falls out of the same algorithm. Every edge carries the step-free "
    "flag of the line it came from, so requesting an accessible route simply skips "
    "non-step-free edges while relaxing. The result is a genuine wheelchair route "
    "through the network rather than a warning attached to an ordinary one.",
)
code([
    "for (const edge of graph.adjacency[current]) {",
    "  if (options.requireAccessible && !edge.isAccessible) continue",
    "  const candidate = currentCost + edge.metres",
    "  if (candidate < best[edge.to]) {",
    "    best[edge.to] = candidate",
    "    previous[edge.to] = current",
    "  }",
    "}",
])

h2("10.5  Generating Turn Instructions")
para(
    "Dijkstra returns a polyline, not directions. An earlier version of the "
    "application therefore gave a single instruction — “follow the campus path” — "
    "while the road fallback gave a dozen, which made the better route feel like the "
    "worse one.",
)
para(
    "Instructions are now derived from the geometry, the same way a routing service "
    "derives them: at each interior vertex, compare the bearing coming in with the "
    "bearing going out and call the difference a turn. Bearings are computed on the "
    "sphere rather than as screen angles.",
)
make_table(
    ["Condition", "Instruction"],
    [
        ("Turn under 25°", "No instruction — the path is effectively straight"),
        ("25° to 55°", "“Bear left” / “Bear right”"),
        ("55° to 125°", "“Turn left” / “Turn right”"),
        ("125° or more", "“Turn sharp left” / “Turn sharp right”"),
        ("Leg shorter than 12 m", "Folded into the next leg rather than announced"),
    ],
    [7.0, 9.6],
    caption="Table 10.1 — Turn classification from path geometry",
)
para(
    "The two thresholds are what make the output usable. A hand-traced curve contains "
    "many small kinks from clicking along it; announcing each would produce “turn "
    "right, turn left, turn right” over ten metres, which is worse than saying "
    "nothing. Ignoring bends under 25 degrees and merging legs shorter than a few paces "
    "turns a traced curve into the two or three instructions a person would actually "
    "give.",
)

h2("10.6  Following the Route")
para(
    "Once walking begins, the application tracks the visitor against the route line.",
)
make_table(
    ["Constant", "Value", "Role"],
    [
        ("Distance to segment", "computed in projected metres",
         "A degree of longitude is much shorter than a degree of latitude at 30° N. "
         "Treating the pair as a plain cartesian plane would overstate east–west error "
         "by about 15% and make the off-route check fire in the wrong direction."),
        ("ADVANCE_METRES", "18 m", "How close to a turn before the banner advances to "
         "the next instruction"),
        ("OFF_ROUTE_METRES", "35 m", "Distance from the line before the walker is "
         "considered to have left it"),
        ("OFF_ROUTE_STRIKES", "3 consecutive fixes", "GPS under trees can throw a "
         "single reading tens of metres sideways. Acting on one would re-route a "
         "walker who never left the path, so roughly ten seconds of genuinely being "
         "elsewhere is required"),
        ("POOR_ACCURACY_METRES", "30 m", "A fix worse than this is too vague to "
         "navigate on; the screen says so rather than guessing"),
        ("ARRIVED_METRES", "15 m", "Arrival at the destination"),
    ],
    [4.2, 3.2, 9.2],
    caption="Table 10.2 — Route-following parameters",
    size=8.5,
)

h2("10.7  Fallback and Detour Detection")
figure("fig-routing.png", "Figure 10.1 — How a walking route is chosen")
para(
    "Campus routing applies when both the origin and the destination lie within 60 "
    "metres of the traced network. Beyond that the walker is somewhere the network "
    "does not cover — off campus, or in a corner nobody has traced yet — and Mapbox’s "
    "road data, imperfect as it is, beats refusing to route at all.",
)
para(
    "The fallback request carries a twelve-second timeout. This is not arbitrary: "
    "fetch has no timeout of its own and Android’s socket timeouts run into minutes, "
    "so on the patchy edge of campus wifi a request can hang far past the point where "
    "the walker has concluded the application is broken. Twelve seconds is generous "
    "for a single request and still short enough to fail honestly.",
)
para(
    "When a fallback route does come back, it is checked for the signature of the "
    "problem this whole chapter exists to solve. If the routed distance exceeds the "
    "straight-line distance by more than a factor of 1.8, the route is flagged as a "
    "detour, and the application says so and offers the direct bearing instead of "
    "quietly sending somebody the long way round. The measured case in §2.2 had a "
    "ratio of about 3.3.",
)

h2("10.8  The Network as Built")
para(
    "The figure below is plotted from the live database rather than drawn, so it shows "
    "the network exactly as it stands.",
)
figure("fig-campus-network.png", "Figure 10.2 — The campus footpath network as captured")
make_table(
    ["Measure", "Value"],
    [
        ("Published paths", "12"),
        ("Survey points across all paths", "177"),
        ("Total footpath length captured", "2.90 km"),
        ("Longest single path", "571 m"),
        ("Shortest single path", "76 m"),
        ("Paths marked step-free", "12 of 12"),
        ("Paths marked lit after dark", "12 of 12"),
        ("Places currently on the map", "10 buildings, 1 tourist spot, 1 photo spot"),
    ],
    [9.6, 7.0],
    caption="Table 10.3 — The campus path network at the time of writing",
)
para(
    "The network covers the central spine of the campus and the approaches to the "
    "hostels and the auditorium. It is not yet complete — extending it is the first "
    "item of future work in Chapter 20 — but it is sufficient to route between the "
    "places currently published, and extending it requires no code, only somebody "
    "walking or tracing more paths.",
)
chapter_gap()


# ===========================================================================
#  11. LANGUAGE AND AUDIO
# ===========================================================================

h1("11.  Multilingual Support and the Audio Guide")

h2("11.1  Two Kinds of Text")
para(
    "The application contains two entirely different kinds of text, and conflating "
    "them is a common way to get bilingual software wrong.",
)
rich([("Interface text ", True),
      ("— button labels, headings, error messages — is fixed at build time and belongs "
       "to the application. It lives in one flat table of 276 phrases with an English "
       "and a Hindi entry for each. A single table rather than per-screen files is "
       "deliberate: it makes a missing Hindi entry a TypeScript error at compile time "
       "rather than a blank label at runtime. Placeholders use named braces and are "
       "filled at call time.", False)])
rich([("Content text ", True),
      ("— building names, descriptions, dress codes — belongs to the university and "
       "lives in the database. It is translated by whoever writes it, in the dashboard, "
       "which is why every displayed column has a Hindi counterpart (migration 0002). "
       "A helper picks the right column for the chosen language and falls back to "
       "English when the Hindi has not been written yet, so a half-translated campus "
       "degrades to a readable page rather than a blank one.", False)])
para(
    "A third category is handled differently again. Facilities, weekdays and entry "
    "rules are stored as stable English keys — drinking_water, mon, permission — and "
    "rendered from the interface table. The same stored row therefore displays as "
    "“Drinking water” or “पीने का पानी” without being written twice, and rewording a "
    "label never breaks stored data.",
)

h2("11.2  The Audio Guide")
para(
    "Narration uses the phone’s own text-to-speech engine through expo-speech. No "
    "audio file is ever recorded, stored, versioned or downloaded, which has three "
    "consequences: adding a language is a text field rather than a recording session; "
    "the feature costs nothing against the storage and egress allowances; and it works "
    "with no connection.",
)
para("Three implementation details carry most of the quality:")
bullet(
    "a tab appears only for a language that actually has a script written. An "
    "administrator who has not yet written the Hindi should not produce a tab that "
    "does nothing when a visitor taps it.",
    bold_lead="Tracks are built from what exists.  ",
)
bullet(
    "speech engines reject or truncate very long strings, so narration is split into "
    "speakable pieces. Splitting happens at sentence ends — including the Devanagari "
    "danda ‘।’, which Hindi uses where English uses a full stop — so a long heritage "
    "description is never cut mid-phrase and the joins are inaudible.",
    bold_lead="Sentence splitting.  ",
)
bullet(
    "Android ships a Hindi voice widely but not universally. Where the phone has no "
    "voice for the chosen language the application says so rather than reading Hindi "
    "text in an English accent and leaving the visitor to wonder what happened. The "
    "dashboard’s preview control gives the same warning to the administrator writing "
    "the script.",
    bold_lead="Missing voices are reported.  ",
)
para(
    "Navigation instructions are spoken through the same mechanism, from a separate "
    "phrase set, so a visitor walking with the application in Hindi is told to turn "
    "left in Hindi.",
)

h2("11.3  Withdrawal of the Third Language")
para(
    "The original specification included Sanskrit as a third narration language, "
    "appropriate to the university’s character. It was implemented — a third tab, a "
    "third database column, a third editor pane — and then withdrawn late in the "
    "project. The reasoning is recorded here because removing a delivered feature is a "
    "decision that has to be defended as much as adding one.",
)
bullet("Android ships a Sanskrit voice on almost no device, so the tab would have been "
       "silent or would have fallen back to a Hindi voice reading Sanskrit text.")
bullet("It was a third script to write for every building and every tourist spot, at a "
       "point where the Hindi was not yet complete for any of them.")
bullet("Nothing had been written in it. Every description_sa column in the live "
       "database was verified null before migration 0005 was written, so nothing was "
       "lost by removing the column.")
para(
    "The withdrawal touched fifteen source files, two type definitions, one migration "
    "and the documentation. Restoring it later would be straightforward: the column is "
    "one line, and the interface structure that made a third language possible was "
    "left in place.",
)
chapter_gap()


# ===========================================================================
#  12. OFFLINE
# ===========================================================================

h1("12.  Offline Capability")

para(
    "A 93-acre campus has places where signal does not reach, and those are exactly "
    "the places where somebody is most likely to be lost. Offline operation is "
    "therefore a functional requirement rather than a refinement.",
)

h2("12.1  Data: Stale-while-revalidate")
para(
    "Every list the application fetches goes through one caching hook. Cached data is "
    "shown immediately and a refresh runs behind it, so the application opens "
    "instantly with what it had rather than showing a spinner over a dead connection. "
    "A visitor who loaded the map at the gate still has it at the far end of the "
    "campus.",
)
para(
    "A failed refresh is not treated as an error when something is already on screen — "
    "it is staleness, reported quietly through a separate flag so the interface can "
    "say “showing saved data” and give the time it was saved. Only when there is "
    "nothing at all to display does a failure become an error.",
)
para(
    "Two details prevent quiet corruption. Cache entries are prefixed with a version "
    "marker, so a change to a stored shape causes old entries to be ignored rather "
    "than deserialised into something the application no longer understands — a silent "
    "crash on launch would be far worse than one slow first load. And a corrupt or "
    "unreadable entry is treated as a cache miss rather than being allowed to break "
    "the screen that asked for it.",
)

h2("12.2  Map Tiles: Offline Packs")
para(
    "Campus data is small; map tiles are not. Mapbox supports downloading a tile pack "
    "for a bounding box and zoom range, and the offline screen offers exactly that for "
    "the campus and roughly 500 metres around it, at zoom levels 14 to 17.",
)
make_table(
    ["Choice", "Value", "Reason"],
    [
        ("Zoom range", "14 to 17",
         "14 shows the whole campus and its surroundings; 17 distinguishes individual "
         "buildings. Each further level roughly quadruples the tile count, so going to "
         "19 would turn a few megabytes into a download nobody on campus wifi would "
         "finish."),
        ("Styles downloaded", "Light and Dark",
         "Offline tiles serve only the exact style they were saved for."),
        ("Style not downloaded", "Satellite",
         "An order of magnitude heavier, and the aerial view is a luxury with a "
         "connection rather than a necessity without one."),
        ("Stall detection", "90 seconds with no progress",
         "Distinguishes a download that has died from one that is merely slow, so the "
         "screen can report failure instead of showing a frozen progress bar."),
    ],
    [3.2, 3.4, 10.0],
    caption="Table 12.1 — Offline map pack parameters",
    size=8.5,
)
note(
    "A bug worth recording: “downloaded, but blank when offline”",
    ["An earlier version saved a single pack using Mapbox’s Street style, while every "
     "map screen in the application renders the Light or the Dark style. The download "
     "reported success, the tiles were stored, and not one of them was ever used — "
     "offline tiles serve only the exact style they were saved for.",
     "The fix was to save one pack per style the application actually renders. The "
     "lesson generalises beyond this bug: a success message from a subsystem is not "
     "evidence that the subsystem did the thing you wanted, and the only test that "
     "counts is switching the phone to aeroplane mode and opening the map."],
    colour=CLAY, fill="FBF0EE",
)

h2("12.3  What Works Offline, and What Does Not")
make_table(
    ["Capability", "Offline"],
    [
        ("Map with all markers, once tiles are downloaded", "Yes"),
        ("Search, filters and the distance-sorted list", "Yes"),
        ("Place detail, photographs already viewed", "Yes (cached images)"),
        ("Audio guide in both languages", "Yes — speech is generated on the device"),
        ("Campus footpath routing and turn-by-turn guidance", "Yes — the graph is built "
         "on the phone from cached geometry"),
        ("AR bearing view", "Yes — GPS and magnetometer only"),
        ("QR scanning of a building or spot code", "Yes"),
        ("Gate check-in", "No — the row cannot be inserted until a connection returns"),
        ("Mapbox road-network fallback routing", "No — it is a network request"),
        ("First load on a phone that has never had a connection", "No"),
        ("Photographs never previously loaded", "No"),
    ],
    [11.0, 5.6],
    caption="Table 12.2 — Offline capability by feature",
)
chapter_gap()


# ===========================================================================
#  13. QR SYSTEM
# ===========================================================================

h1("13.  QR Code System and Campus Signage")

h2("13.1  The Deep Link Scheme")
para(
    "Every QR code in the system encodes a URL in a scheme the application registers "
    "with Android:",
)
code([
    "dsvvgps://building/chaitanya-bhawan      a building",
    "dsvvgps://spot/mahakal-mandir            a tourist spot",
    "dsvvgps://checkin                        the main gate check-in",
    "dsvvgps://record                         the path recorder (staff only)",
])
para(
    "These strings are printed on physical objects, which changes their status. Once a "
    "board is on a wall the link is fixed: the scheme and the slug must keep matching "
    "what the application registers, and changing either means reprinting signs across "
    "a 93-acre campus. The parser is correspondingly conservative — loosening what it "
    "accepts is free, tightening it is not — and it is strict about what it produces, "
    "so an unfamiliar QR code produces “that is not a DSVV code” rather than navigation "
    "to a screen that will not load.",
)
para(
    "The gate code is the one that points at no database row at all. It is a fixed "
    "instruction meaning “record an anonymous arrival”, and it is what fills "
    "visitor_checkins and therefore what makes “visitors today”, the peak-hours chart "
    "and the visitor trend show anything.",
)

h2("13.2  Generation, Printing and Placement")
para(
    "The QR Centre renders a code for every place and for the gate, downloads any of "
    "them as a PNG large enough to print at A4 without softening, and lays selected "
    "codes out six to a page on sign cards carrying a brand header bar, the building "
    "name, the code, the instruction “Scan for information & audio guide”, and a "
    "accent DSVV GPS footer.",
)
para(
    "The deployment model this supports is worth stating, because it is what makes the "
    "system work for a visitor who has never heard of it. A board at the main gate "
    "carries the check-in code and installs the habit; a board outside each building "
    "carries that building’s code. A visitor who scans any of them arrives directly at "
    "the right screen, with the audio guide starting by itself — no search, no typing, "
    "and no need to have known the place’s name.",
)
chapter_gap()


# ===========================================================================
#  14. ANALYTICS
# ===========================================================================

h1("14.  Analytics and Privacy")

h2("14.1  What Is Recorded")
para(
    "Two events are recorded, and both were designed by asking what could be left out. "
    "A gate scan writes a gate name and a timestamp. Opening a building’s detail screen "
    "writes a building reference and a timestamp. There is no device identifier, no "
    "session, no IP address, no user agent and no location trace.",
)
para(
    "The consequence is structural rather than procedural: no amount of access to this "
    "database — by the university, by a future maintainer, or by an attacker — can "
    "reconstruct an individual visitor’s movements, because the information required "
    "to do so was never written down. Privacy that depends on a policy can be reversed "
    "by a policy change; privacy that depends on the absence of a column cannot.",
)

h2("14.2  What the University Learns")
make_table(
    ["Question", "Answered from"],
    [
        ("How many people arrived today, this week, this month?",
         "visitor_checkins, bucketed by day in Asia/Kolkata"),
        ("When are the busy hours?", "visitor_checkins, bucketed by hour"),
        ("Which places attract the most interest?",
         "building_views, aggregated per building and ranked"),
        ("Is interest changing over time?",
         "Both tables over a selectable date range"),
    ],
    [8.4, 8.2],
    caption="Table 14.1 — Questions the analytics answer",
)
para(
    "These are the questions a department actually asks, and none of them requires "
    "knowing who anybody is. The deliberate cost is that questions of the form “what "
    "does a typical visitor do after entering the gate?” cannot be answered at all — "
    "there is no way to link one visitor’s check-in to their later building views. "
    "That is a real analytical loss and it was accepted knowingly.",
)

h2("14.3  Honesty of the Figures")
para(
    "Three measures keep the numbers meaningful rather than merely large.",
)
bullet(
    "the same phone scanning the gate twice within an hour counts once, so a visitor "
    "scanning again or a group passing a phone around does not inflate the footfall "
    "figure. An hour is long enough to stop accidental double counting and short "
    "enough that somebody genuinely leaving and returning is still recorded.",
    bold_lead="A one-hour device cooldown.  ",
)
bullet(
    "the per-minute ceilings of §7.6 stop the tables being flooded, which would make "
    "the figures fiction.",
    bold_lead="A server-side ceiling.  ",
)
bullet(
    "all bucketing converts to Asia/Kolkata before grouping. Without this a five "
    "o’clock morning arrival would be counted at half past eleven the previous night, "
    "and the peak-hours chart would be meaningless.",
    bold_lead="Correct time zone handling.  ",
)
chapter_gap()


# ===========================================================================
#  15. IMPLEMENTATION DETAILS
# ===========================================================================

h1("15.  Implementation Details")

h2("15.1  Repository Structure")
code([
    "dsvv-gps/",
    "├── PROJECT-SPEC.md              the specification the project was built against",
    "├── admin-dashboard/             React + Vite dashboard  (71 source files)",
    "│   ├── src/pages/               one component per route",
    "│   ├── src/components/          shared UI, form controls, QR sign cards",
    "│   ├── src/hooks/               data-fetching hooks",
    "│   ├── src/lib/                 Supabase client, storage, QR, analytics, types",
    "│   └── vercel.json              security headers and SPA rewrite",
    "├── mobile-app/                  React Native + Expo  (80 source files)",
    "│   ├── src/app/                 file-based routes: tabs and stack screens",
    "│   ├── src/components/          UI, map, detail, navigation components",
    "│   ├── src/hooks/               cached queries, audio guide, campus graph",
    "│   ├── src/lib/                 routing, geometry, i18n, cache, theme",
    "│   ├── app.json                 Expo configuration, permissions, deep links",
    "│   └── eas.json                 build profiles and channels",
    "├── supabase/",
    "│   ├── schema.sql               single source of truth for the database",
    "│   └── migrations/              0001 … 0005, applied in order",
    "└── docs/                        generated project documents and figures",
])

h2("15.2  Size of the System")
make_table(
    ["Area", "Files", "Lines"],
    [
        ("Admin dashboard — pages", "14", "4,555"),
        ("Admin dashboard — components", "27", "3,783"),
        ("Admin dashboard — hooks, lib, types, styles", "30", "2,504"),
        ("Mobile — screens", "18", "6,233"),
        ("Mobile — components", "34", "4,289"),
        ("Mobile — hooks, lib, types", "28", "4,581"),
        ("Database — schema and five migrations", "6", "1,165"),
        ("Total", "157", "≈ 27,110"),
    ],
    [8.0, 3.0, 5.6],
    caption="Table 15.1 — Size of the implementation",
)

h2("15.3  Coding Standards Applied")
bullet("TypeScript throughout, in strict mode, with database row types declared in a "
       "types/database.ts mirrored between the two applications, so a schema change "
       "that is not reflected in both produces a compile error.",
       bold_lead="Types from the schema.  ")
bullet("no component may contain a literal colour. The dashboard reads CSS custom "
       "properties; the mobile application reads a typed token object with a complete "
       "light and dark palette. A literal hex value is a colour that works in exactly "
       "one mode, and that is the entire class of bug this prevents.",
       bold_lead="No hard-coded colours.  ")
bullet("comments explain the reason for a decision, not the mechanics of the code. "
       "Nearly every non-obvious constant in the routing engine, the offline layer and "
       "the security policies carries a note saying why it has the value it has — "
       "which is what made writing this document from the source possible.",
       bold_lead="Comments record decisions.  ")
bullet("a failure is reported in terms the screen can act on. The check-in path raises "
       "a typed reason rather than a message, so the screen can translate it into "
       "either language without quoting the database.",
       bold_lead="Typed failures.  ")
bullet("oxlint on the dashboard, expo lint on the mobile application, and a full "
       "TypeScript build before any release build.",
       bold_lead="Linting and type checking.  ")

h2("15.4  Development Process")
para(
    "The project was developed over 76 commits across 16 working days between 10 "
    "August and 9 September 2026, in the phase order set by the specification: the "
    "dashboard first, because the mobile application could not be tested without real "
    "campus data; then the mobile application; then the path network and routing; then "
    "design refinement, the security audit and release engineering.",
)
make_table(
    ["Phase", "Work", "Outcome"],
    [
        ("Analysis and design", "Requirements, the OpenStreetMap survey, technology "
         "selection, schema and security model", "schema.sql and the specification"),
        ("Admin dashboard", "Authentication, content management, media pipeline, QR "
         "Centre, analytics", "Deployed on Vercel; staff can publish"),
        ("Mobile application", "Map, lists, detail screens, audio guide, QR scanner, "
         "Tourist Mode, panorama, offline", "Feature-complete Android build"),
        ("Navigation", "Path capture tools, graph builder, Dijkstra, turn instructions, "
         "route following", "Routing on the campus network"),
        ("Refinement", "Dark theme, Hindi content columns, richer building fields, "
         "withdrawal of the third language", "Migrations 0001, 0002, 0005"),
        ("Hardening and release", "Five-checklist security audit, authorisation "
         "hardening, flood guard, token rotation, CSP, package rename, release builds",
         "Migrations 0003, 0004; distributable APK"),
    ],
    [3.4, 8.0, 5.2],
    caption="Table 15.2 — Development phases",
    size=8.5,
)
chapter_gap()


# ===========================================================================
#  16. TESTING
# ===========================================================================

h1("16.  Testing")

h2("16.1  Approach")
para(
    "Testing was manual and device-based rather than automated, and the reason should "
    "be stated plainly rather than glossed over. The parts of this system most likely "
    "to fail are the parts an automated test in this stack cannot reach: whether a "
    "route makes sense to somebody actually walking it, whether a QR code scans off a "
    "printed sheet, whether the map still draws in aeroplane mode, whether a Hindi "
    "voice exists on a given phone, and whether a row level security policy behaves "
    "the same for a request that never touches the application. Each of those was "
    "tested directly. The absence of a unit test suite is recorded as a limitation in "
    "Chapter 19.",
)
para("Four kinds of verification were used:")
bullet("TypeScript compilation across both applications before every release build, "
       "which is what catches a schema change that reaches only one of them.",
       bold_lead="Static.  ")
bullet("each feature exercised on a physical Android device on the campus itself, "
       "since GPS accuracy under tree canopy cannot be simulated.",
       bold_lead="Functional, on device.  ")
bullet("policies tested by issuing requests directly to the database API with the "
       "public key, bypassing both applications entirely — the same thing an attacker "
       "would do.", bold_lead="Security.  ")
bullet("the contents of the built APK inspected before distribution: manifest "
       "permissions, deep-link scheme, which tokens are present, and which strings "
       "survived a feature removal.", bold_lead="Release artefact.  ")

h2("16.2  Test Cases")
make_table(
    ["#", "Test", "Expected", "Result"],
    [
        ("T-01", "Sign in with valid staff credentials", "Dashboard loads; requested "
         "page restored after redirect", "Pass"),
        ("T-02", "Open a protected route with no session", "Redirected to login, "
         "returned to the page after signing in", "Pass"),
        ("T-03", "Create a building, set the pin by clicking the map",
         "Coordinates populate; row saved; appears in the mobile app without a rebuild",
         "Pass"),
        ("T-04", "Upload an 8 MB camera photograph", "Compressed to ≈200 KB WebP, "
         "thumbnail generated, EXIF discarded", "Pass"),
        ("T-05", "Mark a building inactive", "Disappears from the mobile app; still "
         "editable in the dashboard", "Pass"),
        ("T-06", "Delete a record", "Confirmation dialog names the record; deletion "
         "only on confirm", "Pass"),
        ("T-07", "Generate and print a QR sheet", "Six cards per A4 page; no sidebar "
         "or toolbar in the print output", "Pass"),
        ("T-08", "Scan a printed building code", "Application opens at that building; "
         "audio guide starts", "Pass"),
        ("T-09", "Scan a non-DSVV QR code", "Clear rejection message; no navigation",
         "Pass"),
        ("T-10", "Scan the gate code twice within an hour", "One check-in recorded; "
         "second scan acknowledged, not counted", "Pass"),
        ("T-11", "Search a building by an alternative name", "Matched and listed",
         "Pass"),
        ("T-12", "Walk between two buildings on the network", "Routed along campus "
         "paths; instructions match the bends walked", "Pass"),
        ("T-13", "Request an accessible route", "Non-step-free segments excluded from "
         "the route", "Pass"),
        ("T-14", "Deliberately leave the route while navigating", "Re-planned after "
         "three consecutive off-route fixes, not after one", "Pass"),
        ("T-15", "Navigate to a point off the campus network", "Falls back to road "
         "directions; detour flagged where the ratio exceeds 1.8", "Pass"),
        ("T-16", "Play the audio guide in English and Hindi", "Both speak; sentences "
         "split at the danda without cutting a phrase", "Pass"),
        ("T-17", "Play narration on a phone with no Hindi voice", "Warning shown; no "
         "silent failure", "Pass"),
        ("T-18", "Switch interface language", "All 276 phrases change; preference "
         "survives a restart", "Pass"),
        ("T-19", "Download map tiles, then enable aeroplane mode", "Map, list, detail, "
         "audio guide and campus routing all work", "Pass"),
        ("T-20", "Open the application offline having never connected", "Explicit "
         "empty state; no crash", "Pass"),
        ("T-21", "Open a 360° panorama", "Perspective-correct view responding to drag; "
         "falls back to the flat viewer on failure", "Pass"),
        ("T-22", "Insert into buildings with the anonymous key, no application",
         "Rejected by row level security (SQLSTATE 42501)", "Pass"),
        ("T-23", "Update a real row with the anonymous key and a CHECK-violating "
         "payload", "Empty result — the policy blocked it before the row was examined",
         "Pass"),
        ("T-24", "Read visitor_checkins with the anonymous key", "No rows returned",
         "Pass"),
        ("T-25", "Sign in as an account not present in admins, attempt a write",
         "Rejected — authentication is not authorisation", "Pass"),
        ("T-26", "Exceed the per-minute insert ceiling on an event table",
         "Rejected with SQLSTATE 53400; screen shows the translated ‘busy’ message",
         "Pass"),
        ("T-27", "Inspect the release APK", "One Mapbox token, anon role only, "
         "RECORD_AUDIO absent, deep-link scheme present, signing block present",
         "Pass"),
        ("T-28", "Record a GPS path under tree canopy", "Fixes worse than 25 m "
         "discarded; jitter under 3 m ignored", "Pass"),
    ],
    [1.3, 5.6, 6.9, 1.8],
    caption="Table 16.1 — Test cases and results",
    size=8.5,
)

h2("16.3  Device Coverage")
para(
    "Testing was carried out on physical Android hardware on the campus. The "
    "application targets Android 7.0 and later; the minimum practical requirement is a "
    "device with GPS, a camera and a magnetometer, the last of which is needed only "
    "for the AR bearing view and whose absence is detected and reported rather than "
    "producing a compass that does not move.",
)

h2("16.4  Defects Found and Fixed")
para(
    "The defects worth recording are those where the system reported success while "
    "doing the wrong thing, because those are the ones testing exists to catch.",
)
make_table(
    ["Defect", "Symptom", "Cause and fix"],
    [
        ("Offline map downloaded but blank",
         "Download completed; map empty in aeroplane mode",
         "Tiles were saved for a style the application never renders. Now one pack per "
         "rendered style."),
        ("Panorama rendered black",
         "360° viewer showed a black rectangle, no error anywhere",
         "The mobile GPU texture path does not decode WebP; it reports success and "
         "yields a blank texture. Panoramas are now encoded as JPEG."),
        ("Campus route gave one instruction",
         "“Follow the campus path” where the road fallback gave a dozen",
         "The graph knew every bend but had no way to say so. Turn instructions are "
         "now derived from the geometry (§10.5)."),
        ("Re-routing on a single bad fix",
         "A walker who never left the path was re-routed under trees",
         "One GPS outlier was enough. Three consecutive off-route fixes are now "
         "required."),
        ("Language row read “Language · Language”",
         "The row for switching language was unreadable in one language",
         "It was being passed through the translation table. It now reads "
         "“भाषा · Language” in both scripts at once."),
        ("Database error text on the public check-in screen",
         "PostgreSQL table and column names shown to a visitor",
         "The client now raises a typed reason; the screen translates it."),
        ("Stale bundle shipped a revoked token",
         "An export produced an identical bundle still containing the old token",
         "The bundler cache does not track environment-file changes. Builds now clear "
         "it, and the built artefact is inspected rather than trusted."),
    ],
    [3.8, 5.4, 7.4],
    caption="Table 16.2 — Defects found during testing and their resolution",
    size=8.5,
)
note(
    "What this list has in common",
    ["In every case the subsystem reported success. The download succeeded, the texture "
     "loaded, the route was returned, the export completed. Nothing logged an error and "
     "nothing threw.",
     "The practice that caught them, and the one carried into release engineering in "
     "Chapter 17, is to verify the artefact that actually ships rather than the source "
     "or the success message: open the map in aeroplane mode, look inside the APK, read "
     "the bundle."],
    colour=TEAL, fill="EDF6F3",
)
chapter_gap()


# ===========================================================================
#  17. DEPLOYMENT
# ===========================================================================

h1("17.  Deployment and Release Management")

h2("17.1  Database")
para(
    "The database is created by pasting supabase/schema.sql into the Supabase SQL "
    "editor and running it, followed by the five migrations in order. Two steps that "
    "the file cannot perform itself must then be done by hand, and neither is "
    "load-bearing on its own:",
)
numbered("Turn off “Allow new users to sign up” in the authentication settings. This "
         "stops a stranger obtaining an account at all.")
numbered("Create each administrator under Authentication → Users, and add their "
         "user_id to the admins table. This means an account is worth nothing without "
         "a second, deliberate action — so if the sign-up setting is ever switched "
         "back on, the database is still not open to whoever finds the public key "
         "inside the APK.")

h2("17.2  Admin Dashboard")
para(
    "The dashboard is built by Vite into static files and deployed on Vercel, which "
    "rebuilds automatically from the repository. Environment variables are configured "
    "in the Vercel project rather than committed. Its vercel.json adds a rewrite so "
    "client-side routes resolve on refresh, and a set of security headers: a Content "
    "Security Policy restricting scripts to the application’s own origin and network "
    "connections to Supabase and Mapbox, HTTP Strict Transport Security, "
    "frame-ancestors 'none' to prevent framing, and object-src 'none'.",
)

h2("17.3  Mobile Application")
para(
    "Android builds are produced by EAS Build in the cloud. Three profiles are "
    "defined: development, which includes the development client for day-to-day work; "
    "preview, which produces an installable APK for testers; and production, which "
    "produces an app bundle for store submission. Preview and production both "
    "auto-increment the version code, and both restrict the build to the two "
    "architectures Android phones actually use.",
)
make_table(
    ["Property", "Value"],
    [
        ("Application name", "DSVV GPS"),
        ("Version", "1.1.0"),
        ("Android package", "com.vivekpatidar.dsvvgps"),
        ("Deep link scheme", "dsvvgps://  (building, spot, checkin)"),
        ("Permissions requested", "CAMERA, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION"),
        ("Permissions blocked", "RECORD_AUDIO — merged in by a dependency; the "
         "application does not record audio"),
        ("Runtime version policy", "appVersion — an over-the-air update reaches only "
         "builds with a matching version"),
        ("Update channels", "development, preview, production"),
    ],
    [5.0, 11.6],
    caption="Table 17.1 — Android build configuration",
    size=9,
)
note(
    "The package name was changed late in the project, deliberately",
    ["The application was originally configured as in.ac.dsvv.gps — the university’s "
     "own domain namespace in reverse. A published package name is locked globally and "
     "permanently, and claiming a namespace that belongs to the university under a "
     "personal developer account would assert an authority the project does not have.",
     "It was changed to com.vivekpatidar.dsvvgps before any public release. The cost is "
     "that the new build is a different application to Android: testers holding the old "
     "one must uninstall it first, because neither the package name nor the signing key "
     "matches and there is therefore no upgrade path."],
    colour=SKY, fill="EEF4FB",
)

h2("17.4  Updating After Release")
para(
    "Two update paths exist and the distinction matters operationally.",
)
rich([("Content changes ", True),
      ("— a new building, a corrected timing, a replaced photograph, a new footpath — "
       "require no release at all. They are database rows, and they reach every "
       "installed copy the next time a screen is opened.", False)])
rich([("JavaScript changes ", True),
      ("— a fixed screen, a new feature written in TypeScript — ship over the air "
       "through EAS Update. The application downloads the new bundle and applies it on "
       "the next launch. Only builds whose runtime version matches receive it, which "
       "is why bumping the application version orphans older installations from the "
       "update channel.", False)])
rich([("Native changes ", True),
      ("— a new Expo module, an upgraded map SDK, a permission change — require a new "
       "build and redistribution. This is the path that costs a build and a reinstall, "
       "and is the reason native dependencies were settled early.", False)])

h2("17.5  Distribution")
para(
    "The application is currently distributed as a direct APK download, which is "
    "sufficient for departmental evaluation and for testing on campus. Publishing "
    "through the Google Play Store is the next step and has requirements beyond the "
    "technical, which are recorded here as outstanding rather than omitted:",
)
bullet("a privacy policy at a public URL. This is mandatory because the application "
       "requests fine location, and none currently exists.")
bullet("written permission from the department to publish an application using the "
       "university’s name, emblem and photographs under a personal developer account.")
bullet("for a personal developer account opened after late 2023, a closed test with at "
       "least twelve testers running continuously for fourteen days before production "
       "access is granted. Organisation accounts are exempt.")
bullet("the Android signing keystore, held by EAS, must be backed up. It becomes the "
       "upload key, and losing it means the application cannot be updated on the store "
       "under the same listing.")
bullet("two permissions merged into the manifest by upstream React Native and Expo "
       "packages — SYSTEM_ALERT_WINDOW and DUMP — should be blocked before submission, "
       "as RECORD_AUDIO already is.")
chapter_gap()


# ===========================================================================
#  18. RESULTS
# ===========================================================================

h1("18.  Results")

h2("18.1  Objectives Against Outcomes")
make_table(
    ["Objective (§1.4)", "Outcome"],
    [
        ("Searchable map of every building, heritage site and photo spot",
         "Achieved. Map with category-coloured markers, text search across names, "
         "alternative names and categories in both languages, and a distance-sorted "
         "list."),
        ("Guide a visitor on foot along the university’s own footpaths",
         "Achieved. 2.90 km of footpath captured; Dijkstra routing on the device with "
         "turn-by-turn instructions derived from the geometry; a step-free option."),
        ("Narrate each place in English and Hindi on the device",
         "Achieved. On-device text-to-speech, a tab per available script, sentence "
         "splitting at the Devanagari danda, missing voices reported."),
        ("Open any place by scanning a QR code on its signboard",
         "Achieved. Deep-link scheme registered, codes generated for every place, "
         "printable six-per-page signage."),
        ("Staff manage all content themselves",
         "Achieved. Seven dashboard sections covering every column, coordinates by "
         "map click, drag-and-drop photographs, path drawing on imagery."),
        ("Work without an internet connection",
         "Achieved with one exception. Map, search, detail, narration and campus "
         "routing all work offline; the gate check-in requires a connection."),
        ("Anonymous visitor statistics",
         "Achieved. Two event tables holding a place and a timestamp and nothing more; "
         "four statistics and three charts derived from them."),
        ("Operate entirely within free tiers",
         "Achieved. No payment method is registered with any provider and no service "
         "is close to its limit."),
    ],
    [5.6, 11.0],
    caption="Table 18.1 — Objectives against outcomes",
    size=9,
)

h2("18.2  The System as Delivered")
make_table(
    ["Measure", "Value"],
    [
        ("Applications delivered", "Android application and web dashboard"),
        ("Source files", "157"),
        ("Lines of TypeScript and SQL", "≈ 27,100"),
        ("Database tables / views / functions", "8 / 1 / 3"),
        ("Row level security policies", "34 across the tables and storage"),
        ("Interface phrases per language", "276"),
        ("Screens in the mobile application", "14"),
        ("Dashboard sections", "7"),
        ("Campus footpath network", "12 paths, 177 survey points, 2.90 km"),
        ("Content published at the time of writing",
         "10 buildings, 1 tourist spot, 1 photography spot"),
        ("Commits", "76, over 16 working days"),
        ("Recurring cost", "None"),
    ],
    [8.0, 8.6],
    caption="Table 18.2 — The system as delivered",
)

h2("18.3  Content Status")
para(
    "The system is complete; the campus content within it is not, and the distinction "
    "is worth being precise about because it is the honest answer to “is this ready "
    "for visitors?”. Every mechanism works. What remains is data entry, and it needs "
    "no developer.",
)
make_table(
    ["Content", "Status", "Remaining"],
    [
        ("Buildings published", "10", "The campus has considerably more; adding one is "
         "a form"),
        ("English descriptions", "10 of 10", "Several are a single line and would "
         "benefit from expansion"),
        ("Hindi names and short descriptions", "1 of 10",
         "The bilingual mechanism is complete and proven; the writing is not"),
        ("Cover photographs", "7 of 10", "Three places have none; two of the seven are "
         "below the resolution the hero area wants"),
        ("360° panoramas", "3 buildings, 1 tourist spot", "Optional per place"),
        ("Tourist spots", "1", "The temple precinct merits several; the one present is "
         "also filed under the wrong category"),
        ("Photography spots", "1", "Staff-curated; grows as staff choose"),
        ("Footpath network", "2.90 km", "Covers the central spine; the outer campus is "
         "not yet traced"),
    ],
    [4.6, 4.0, 8.0],
    caption="Table 18.3 — Campus content status at the time of writing",
    size=9,
)
chapter_gap()


# ===========================================================================
#  19. LIMITATIONS
# ===========================================================================

h1("19.  Limitations and Known Issues")

para(
    "These are stated plainly. A limitation recorded honestly is defensible; one "
    "discovered by an examiner is not.",
)
make_table(
    ["Limitation", "Detail and mitigation"],
    [
        ("No automated test suite",
         "Verification is manual and device-based, for the reasons in §16.1. A "
         "regression in the geometry functions — bearings, distance to a segment, graph "
         "construction — would not be caught automatically, and those are pure "
         "functions that unit tests would suit well. This is the first item of "
         "engineering work in Chapter 20."),
        ("Android only in practice",
         "The codebase is cross-platform and an iOS bundle identifier is configured, "
         "but no iOS build has been produced or tested. iOS-specific behaviour around "
         "location permissions and speech voices is therefore unverified."),
        ("The footpath network is partial",
         "2.90 km covers the central spine. Routing between two points that are both "
         "off the network falls back to road directions, which is exactly the "
         "behaviour the project exists to avoid. Extending it requires no code."),
        ("No indoor navigation",
         "Deliberately out of scope. The floor guide — a list of what is on each floor "
         "— is the substitute, and it is a weaker one inside a large building."),
        ("Campus content is incomplete",
         "Particularly the Hindi content, where the mechanism is complete and the "
         "writing is not. A Hindi reader currently sees a Hindi interface with English "
         "building names on most records."),
        ("Check-in requires a connection",
         "The one feature that cannot work offline. A queued write that flushed on "
         "reconnection would fix it, at the cost of making the timestamp less reliable."),
        ("The flood guard can be abused into denial of service",
         "A global ceiling means somebody flooding the table can make honest check-ins "
         "fail while they keep it up. This was accepted knowingly in exchange for "
         "storing nothing that identifies a caller (§7.6)."),
        ("Dependence on third-party free tiers",
         "Supabase, Mapbox, Vercel and EAS are all free today on the terms this project "
         "relies on. A change to any of those terms is outside the project’s control. "
         "The data is portable — the schema is plain PostgreSQL and the media are "
         "ordinary files — but a migration would be real work."),
        ("Magnetometer dependence in the AR view",
         "The bearing arrow needs a compass. Its absence or miscalibration is detected "
         "and reported rather than producing a confidently wrong arrow, but the feature "
         "is simply unavailable on a device without one."),
        ("Accessibility flags are staff-asserted",
         "Whether a path is step-free is a checkbox someone ticked, not a measurement. "
         "A wrongly ticked path produces a wheelchair route that is not step-free."),
    ],
    [4.8, 11.8],
    caption="Table 19.1 — Limitations and known issues",
    size=9,
)
chapter_gap()


# ===========================================================================
#  20. FUTURE SCOPE
# ===========================================================================

h1("20.  Future Scope")

h2("20.1  Immediate — Completing What Exists")
bullet("complete the campus content: the remaining buildings, the Hindi names and "
       "descriptions across all records, replacement photographs for the low-resolution "
       "covers, and the temple precinct as tourist spots.",
       bold_lead="Content.  ")
bullet("extend the footpath network beyond the central spine to the whole campus, "
       "using the tools already built. This is the single change that would most "
       "improve the visitor experience and requires no code.",
       bold_lead="Path coverage.  ")
bullet("unit tests for the pure geometry and graph functions — bearing, distance to a "
       "segment, graph construction, shortest path, turn classification. They are "
       "pure, deterministic and the most costly place in the system for a regression "
       "to hide.", bold_lead="A test suite.  ")
bullet("a privacy policy and the departmental permission needed for a Play Store "
       "listing (§17.5).", bold_lead="Publication.  ")

h2("20.2  Near Term — Natural Extensions")
bullet("an offline write queue so a gate check-in made without signal is recorded when "
       "the connection returns — the one remaining gap in offline operation.",
       bold_lead="Queued check-ins.  ")
bullet("events, notices and temporary closures attached to a place and shown on its "
       "detail screen. The schema already carries timings and closure days; an events "
       "table would be a small addition.",
       bold_lead="Campus events.  ")
bullet("Firebase Cloud Messaging was in the original plan for this and remains free on "
       "the Spark plan. It would let the university tell visitors already on campus "
       "about a programme or a closure.",
       bold_lead="Push notifications.  ")
bullet("the marker colours, floor guide and facility icons already exist; a list of "
       "what is open right now, ranked by distance, would be a small screen built "
       "entirely from data already present.",
       bold_lead="An “open now” view.  ")
bullet("a printed map is the one artefact the dashboard cannot yet produce, and it "
       "would serve visitors without a smartphone. The path geometry and the place "
       "coordinates are all present.",
       bold_lead="Printable campus map.  ")

h2("20.3  Longer Term")
bullet("floor plans as overlaid images with tappable rooms would extend the system "
       "inside the larger academic blocks, where the floor guide is weakest.",
       bold_lead="Indoor guidance.  ")
bullet("a third and fourth language are a column and a column of phrases. The "
       "structure survived the withdrawal of Sanskrit intact, and the interface table "
       "is already shaped for it.",
       bold_lead="More languages.  ")
bullet("the check-in data would support a shuttle or a guided-tour route planner, "
       "since the graph and the geometry are already in place.",
       bold_lead="Routing beyond walking.  ")
bullet("nothing in the schema, the dashboard or the routing engine is specific to this "
       "campus beyond its content. Another institution could adopt the system by "
       "creating a Supabase project, entering its buildings and tracing its paths.",
       bold_lead="Deployment at other campuses.  ")

h2("20.4  Scalability")
para(
    "Three scaling questions have answers worth stating. The content tables stop "
    "growing once the campus is entered, so they are not a scaling concern at all. The "
    "event tables grow without bound, which is why aggregation happens in SQL and why "
    "the per-minute ceilings exist; at realistic visitor numbers the free tier holds "
    "years of events. The routing graph is the one component with an algorithmic "
    "limit: Dijkstra with a linear scan is comfortable at a few hundred nodes and "
    "would need a priority queue an order of magnitude beyond that — a contained "
    "change to one function, with the interface around it unaffected.",
)
chapter_gap()


# ===========================================================================
#  21. CONCLUSION
# ===========================================================================

h1("21.  Conclusion")

para(
    "DSVV GPS set out to solve a specific, observable problem: a visitor at the main "
    "gate of a 93-acre campus cannot find where they are going, and no general-purpose "
    "application can help them, because the campus’s own footpaths appear in no public "
    "dataset. That claim was measured rather than assumed, and the measurement — 129 "
    "mapped ways within 700 metres of the campus centre, not one of them a footpath, "
    "and 1.67 kilometres of routed walking for a 500-metre journey — is what determined "
    "the shape of everything that followed.",
)
para(
    "The system delivered is two applications over one managed database. A visitor "
    "opens the application without an account, finds any published place by map, list "
    "or QR code, hears it described aloud in English or Hindi by their own phone, and "
    "is walked to it along the university’s own paths by a routing engine that runs on "
    "the device and needs no network. A member of staff maintains all of it from a "
    "browser — including the footpath network itself — without writing SQL, typing a "
    "coordinate or asking a developer for anything.",
)
para(
    "Three aspects of the work are worth drawing out as the substance of the "
    "contribution rather than as features.",
)
rich([("Routing where no map data exists.  ", True),
      ("Capturing a path network with tools a non-programmer can use, compiling it "
       "into a graph on the phone, routing over it with Dijkstra’s algorithm, deriving "
       "turn instructions from the geometry, and tracking progress against the line — "
       "with an honest fallback and a detour check for the case the network does not "
       "cover. This is the part of the system that could not be bought or "
       "substituted.", False)])
rich([("Security enforced where it cannot be bypassed.  ", True),
      ("With no application server, every rule lives in the database. That decision "
       "was tested against its own threat model, and the audit found a real "
       "authorisation flaw — thirty policies that granted write access to any "
       "authenticated account — which was fixed by making authorisation a row somebody "
       "deliberately inserted rather than a setting in a dashboard.", False)])
rich([("Privacy by absence.  ", True),
      ("The analytics answer the questions the department actually asks while storing "
       "nothing that identifies a visitor. This constrained the design in real ways — "
       "it is why rate limiting is global rather than per caller — and it is a "
       "property no future policy change can quietly reverse, because the columns that "
       "would be needed do not exist.", False)])
para(
    "The project also produced its share of instructive mistakes, and they are "
    "recorded in this document rather than tidied out of it: an offline map that "
    "downloaded successfully and rendered nothing, a panorama that loaded successfully "
    "and drew black, a security probe whose result was meaningless because the test "
    "itself was invalid, a released bundle that carried a revoked token because a "
    "cache had not been cleared. Each reported success while doing the wrong thing, "
    "and together they taught the practice that the release procedure now follows — "
    "verify the artefact that ships, not the source and not the success message.",
)
para(
    "What remains before the system serves the campus at full value is not engineering "
    "but content: more buildings, the Hindi text, better photographs, and more of the "
    "campus walked and traced. That this is the remaining work, and that none of it "
    "requires a developer, is the clearest evidence that the system was built the "
    "right way round.",
)
chapter_gap()


# ===========================================================================
#  22. REFERENCES
# ===========================================================================

h1("22.  References")

references = [
    "React Native documentation. Meta Platforms. https://reactnative.dev/docs/getting-started",
    "Expo SDK documentation. Expo. https://docs.expo.dev",
    "Expo Router — file-based routing for React Native. https://docs.expo.dev/router/introduction/",
    "React documentation. Meta Platforms. https://react.dev",
    "Vite — next generation frontend tooling. https://vite.dev",
    "Tailwind CSS documentation. https://tailwindcss.com/docs",
    "TypeScript handbook. Microsoft. https://www.typescriptlang.org/docs/handbook/",
    "Supabase documentation. https://supabase.com/docs",
    "PostgreSQL 16 documentation — Row Security Policies. "
    "https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
    "PostgreSQL 16 documentation — Date/Time functions and time zone handling. "
    "https://www.postgresql.org/docs/current/functions-datetime.html",
    "PostgREST documentation — the REST interface Supabase exposes. https://postgrest.org",
    "Mapbox GL JS documentation. https://docs.mapbox.com/mapbox-gl-js/guides/",
    "@rnmapbox/maps — Mapbox for React Native. https://rnmapbox.github.io/docs/",
    "Mapbox Directions API documentation. https://docs.mapbox.com/api/navigation/directions/",
    "Mapbox offline maps guide. https://docs.mapbox.com/help/troubleshooting/mobile-offline/",
    "OpenStreetMap and the Overpass API, used for the campus map-data survey in §2.2. "
    "https://overpass-api.de",
    "Dijkstra, E. W. (1959). “A note on two problems in connexion with graphs.” "
    "Numerische Mathematik, 1(1), 269–271.",
    "Veness, C. Calculation of distance, bearing and more between latitude/longitude "
    "points. Movable Type Scripts. https://www.movable-type.co.uk/scripts/latlong.html",
    "Cormen, T. H., Leiserson, C. E., Rivest, R. L. and Stein, C. Introduction to "
    "Algorithms, 3rd edition. MIT Press, 2009 — single-source shortest paths.",
    "OWASP Top Ten. Open Worldwide Application Security Project. https://owasp.org/www-project-top-ten/",
    "OWASP Mobile Application Security Verification Standard. https://mas.owasp.org",
    "Content Security Policy Level 3. W3C. https://www.w3.org/TR/CSP3/",
    "WebGL specification. Khronos Group — the fragment-shader panorama viewer. "
    "https://registry.khronos.org/webgl/specs/latest/1.0/",
    "Android developer documentation — deep links and intent filters. "
    "https://developer.android.com/training/app-links/deep-linking",
    "Android developer documentation — app permissions best practices. "
    "https://developer.android.com/training/permissions/usage-notes",
    "Google Play Console Help — app testing requirements for personal developer "
    "accounts. https://support.google.com/googleplay/android-developer/answer/14151465",
    "Expo Application Services — Build and Update documentation. https://docs.expo.dev/eas/",
    "Vercel documentation — configuration and headers. https://vercel.com/docs",
    "Web Speech API — SpeechSynthesis, used by the dashboard’s narration preview. "
    "MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis",
    "Unicode Standard, Chapter 12 — South and Central Asia I, Devanagari. "
    "The Unicode Consortium. https://www.unicode.org/versions/latest/",
    "Recharts documentation — the dashboard’s charting library. https://recharts.org",
    "Lucide icon library. https://lucide.dev",
]
for index, reference in enumerate(references, start=1):
    paragraph = para(after=4, size=9.5)
    run = paragraph.add_run("[%d]  " % index)
    run.bold = True
    run.font.size = Pt(9.5)
    run = paragraph.add_run(reference)
    run.font.size = Pt(9.5)
chapter_gap()


# ===========================================================================
#  APPENDICES
# ===========================================================================

h1("Appendix A — Database Schema Summary")

para(
    "The complete schema is supabase/schema.sql in the repository (693 lines), "
    "followed by five migrations. Reproduced below is the structural core: the tables, "
    "the security function every policy consults, and one policy of each kind as a "
    "pattern for the rest.",
)

h2("A.1  Tables")
code([
    "create table buildings (          -- 36 columns; see Table 6.1",
    "  id uuid primary key default gen_random_uuid(),",
    "  slug text unique not null,      -- printed inside every QR code",
    "  name text not null, name_hi text,",
    "  category text not null,         -- academic|hostel|temple|admin|sports|facility",
    "  short_desc text, short_desc_hi text,",
    "  description text, description_hi text,",
    "  latitude double precision not null,",
    "  longitude double precision not null,",
    "  floor_count int, capacity text, capacity_hi text,",
    "  opens_at time, closes_at time, closed_on text[] default '{}',",
    "  entry_rule text check (entry_rule is null or",
    "    entry_rule in ('open','permission','residents')),",
    "  contact text, email text, website_url text,",
    "  in_charge text, in_charge_hi text,",
    "  departments text[] default '{}', departments_hi text[] default '{}',",
    "  facilities text[] default '{}', landmark text, landmark_hi text,",
    "  nearest_gate text, nearest_gate_hi text,",
    "  floor_guide jsonb default '[]'::jsonb",
    "    check (jsonb_typeof(floor_guide) = 'array'),",
    "  established_year int check (established_year is null or",
    "    established_year between 1800 and extract(year from now())::int + 1),",
    "  alt_names text[] default '{}',",
    "  photos text[] default '{}', cover_photo text,",
    "  video_url text, panorama_url text,",
    "  is_accessible boolean default false,",
    "  is_active boolean default true,",
    "  created_at timestamptz default now(),",
    "  updated_at timestamptz default now()",
    ");",
    "",
    "create table tourist_spots (...);   -- heritage fields; see Table 6.2",
    "create table photo_spots   (...);",
    "create table visitor_checkins (id uuid pk, gate text, checked_in_at timestamptz);",
    "create table building_views   (id uuid pk, building_id uuid references buildings",
    "                               on delete cascade, viewed_at timestamptz);",
    "create table campus_paths  (id uuid pk, name text, points jsonb not null,",
    "                            is_accessible bool, is_lit bool, is_active bool);",
    "create table path_recordings (id uuid pk, points jsonb not null, recorded_at);",
    "create table admins (user_id uuid pk references auth.users on delete cascade,",
    "                     email text, added_at timestamptz);",
])

h2("A.2  The authorisation function")
code([
    "create or replace function is_admin()",
    "returns boolean language sql stable security definer",
    "set search_path = ''",
    "as $$",
    "  select exists (",
    "    select 1 from public.admins where user_id = (select auth.uid())",
    "  );",
    "$$;",
])

h2("A.3  Policy patterns")
code([
    "-- Anonymous visitors read only what has been published.",
    "create policy \"Public reads active buildings\" on buildings",
    "  for select to anon using (is_active = true);",
    "",
    "-- Administrators — membership of admins, not merely a session.",
    "create policy \"Admins update buildings\" on buildings",
    "  for update to authenticated",
    "  using (is_admin()) with check (is_admin());",
    "",
    "-- Event tables: anonymous insert, no read-back.",
    "create policy \"Public records a check-in\" on visitor_checkins",
    "  for insert to anon, authenticated with check (true);",
    "create policy \"Admins read check-ins\" on visitor_checkins",
    "  for select to authenticated using (is_admin());",
    "",
    "-- Storage: public read of the bucket, administrator-only write.",
    "create policy \"Public reads media\" on storage.objects",
    "  for select to anon, authenticated using (bucket_id = 'media');",
    "create policy \"Admins upload media\" on storage.objects",
    "  for insert to authenticated",
    "  with check (bucket_id = 'media' and is_admin());",
])

h2("A.4  Flood guard")
code([
    "create or replace function guard_checkin_flood() returns trigger",
    "language plpgsql security definer set search_path = '' as $$",
    "declare recent bigint;",
    "begin",
    "  select count(*) into recent from public.visitor_checkins",
    "  where checked_in_at > now() - interval '1 minute';",
    "  if recent >= 120 then",
    "    raise exception 'Too many check-ins right now. Please try again in a minute.'",
    "      using errcode = '53400';",
    "  end if;",
    "  return new;",
    "end;",
    "$$;   -- building_views uses the same pattern with a ceiling of 600",
])
page_break()

h1("Appendix B — Configuration")

para(
    "No credential is committed. Each package tracks a .env.example listing every "
    "variable with a comment explaining where to obtain it; the .env holding real "
    "values is ignored by git.",
)

h2("B.1  Admin dashboard — admin-dashboard/.env")
code([
    "VITE_SUPABASE_URL=https://<project-ref>.supabase.co",
    "VITE_SUPABASE_ANON_KEY=<the anon / public key, never service_role>",
    "VITE_MAPBOX_TOKEN=<public token, URL-restricted to the dashboard domain>",
    "VITE_CAMPUS_CENTER_LAT=29.99...",
    "VITE_CAMPUS_CENTER_LNG=78.19...",
    "VITE_CAMPUS_DEFAULT_ZOOM=16",
])

h2("B.2  Mobile application — mobile-app/.env")
code([
    "EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co",
    "EXPO_PUBLIC_SUPABASE_ANON_KEY=<the anon / public key>",
    "EXPO_PUBLIC_MAPBOX_TOKEN=<public token, UNRESTRICTED — see the note below>",
    "EXPO_PUBLIC_CAMPUS_CENTER_LAT=29.99...",
    "EXPO_PUBLIC_CAMPUS_CENTER_LNG=78.19...",
    "EXPO_PUBLIC_CAMPUS_DEFAULT_ZOOM=15",
])
note(
    "Two Mapbox tokens, not one",
    ["The dashboard’s token is restricted by URL to the dashboard’s own domain, because "
     "it is served publicly in a JavaScript bundle before login.",
     "The mobile token must be unrestricted. A native application sends no Referer "
     "header, so a URL-restricted token is rejected by the Directions API and "
     "turn-by-turn navigation fails on every phone. It is instead scoped to public "
     "styles and directions only.",
     "Values prefixed EXPO_PUBLIC_ are inlined into the JavaScript bundle at build time "
     "and therefore ship over the air, not only in a native build — which is why "
     "rotating one requires clearing the bundler cache and re-exporting."],
)

h2("B.3  Where each value also has to be set")
make_table(
    ["Environment", "Set in", "Note"],
    [
        ("Local development", ".env in each package", "Never committed"),
        ("Dashboard production", "Vercel project environment variables",
         "Applied at build time"),
        ("Mobile builds and OTA updates", "EAS server-side environments "
         "(development / preview / production)",
         "EAS keeps its own variable store, which overrides the local .env. A value "
         "changed only locally will not reach a cloud build or an over-the-air update."),
    ],
    [4.4, 5.6, 6.6],
    caption="Table B.1 — Where configuration values must be set",
    size=9,
)
page_break()

h1("Appendix C — Setting the System Up From Scratch")

h2("C.1  Backend")
numbered("Create a free Supabase project and note its URL and anon key.")
numbered("Open the SQL editor, paste supabase/schema.sql, and run it.")
numbered("Run the five migration files in supabase/migrations in numerical order.")
numbered("Under Authentication → Sign In / Providers, turn off “Allow new users to "
         "sign up”.")
numbered("Under Authentication → Users, create each administrator account.")
numbered("In the SQL editor, add each of them to the admins table:  insert into admins "
         "(user_id, email) select id, email from auth.users where email = '…';")
numbered("Confirm the media storage bucket exists and is public — the schema creates "
         "it.")

h2("C.2  Admin dashboard")
code([
    "cd admin-dashboard",
    "npm install",
    "cp .env.example .env      # then fill in every value",
    "npm run dev               # http://localhost:5173",
    "",
    "npm run build             # tsc -b, then the production build",
])
para(
    "For deployment, import the repository into Vercel, set the root directory to "
    "admin-dashboard, add the environment variables, and deploy. Then restrict the "
    "dashboard’s Mapbox token to the deployed domain in the Mapbox account.",
)

h2("C.3  Mobile application")
para(
    "Expo Go will not run this application. It depends on @rnmapbox/maps, which "
    "contains native code that Expo Go does not bundle, and the application crashes "
    "the moment a map renders. A development build is required — a custom build of the "
    "application containing the native modules, installed once on the device. After "
    "that, the development server connects to it exactly as Expo Go would, and "
    "JavaScript changes still hot-reload.",
)
code([
    "npm install -g eas-cli",
    "eas login                                  # free Expo account",
    "",
    "cd mobile-app",
    "npm install",
    "cp .env.example .env                       # then fill in every value",
    "",
    "eas build --profile development --platform android   # once, and again only",
    "                                                     # when native deps change",
    "npx expo start                             # open the development build",
    "",
    "eas build --profile preview --platform android       # installable APK",
    "eas update --branch preview                          # JavaScript over the air",
])

h2("C.4  Regenerating this document")
code([
    "python docs/figures/make-figures.py             # redraw the five diagrams",
    "python docs/generate-project-documentation.py   # rebuild the document",
])
para(
    "The figures script reads docs/figures/campus-network.json, which was exported "
    "from the live database, so Figure 10.2 reflects the network as it stood at "
    "export. Re-exporting that file and re-running both scripts brings every figure "
    "and statistic in this document up to date.",
)
page_break()


# ===========================================================================
#  APPENDIX D — SCREENSHOT CHECKLIST  (built from what was placed above)
# ===========================================================================

h1("Appendix D — Screenshot Checklist")

para(
    "Every space reserved in this document, in one list. Tick each as it is inserted. "
    "Dashboard captures are a browser viewport at desktop width; mobile captures are "
    "portrait screenshots from an Android phone with campus data loaded and location "
    "permission granted.",
)

make_table(
    ["✔", "No.", "What to capture", "Section"],
    [("", number, caption,
      "§8" if number.startswith("8") else "§9")
     for number, caption in SHOT_INDEX],
    [1.0, 1.4, 11.6, 2.6],
    caption="Table D.1 — Screenshots to be inserted",
    size=9,
)

para(
    "A practical note on taking them. Put the phone into dark mode only for the two "
    "screenshots that call for it, and light mode for the rest, so the set reads as "
    "one system. Take the navigation and AR captures outdoors on the campus with a "
    "genuine GPS fix rather than in an emulator — an emulated position produces a "
    "plausible-looking screen that an examiner familiar with the campus will "
    "recognise as wrong.",
    size=10,
)

para(
    "Insert each image directly into its placeholder cell in the document and delete "
    "the placeholder text. The cell will grow to fit; the caption beneath it is "
    "already written and numbered, and will appear in the List of Figures when the "
    "contents pages are refreshed.",
    size=10,
)


# ===========================================================================
#  SAVE
# ===========================================================================

update_fields_on_open()
document.save(OUT)

print("Written: %s" % OUT)
print("  figures generated : %d" % (len(FIGURE_INDEX) - len(SHOT_INDEX)))
print("  screenshot spaces : %d" % len(SHOT_INDEX))
print("  tables captioned  : see the List of Tables in the document")

h2("7.8  Security Audit")
para(
    "Before deployment the system was audited against five checklists covering secret "
    "leakage, personal-data flow, production readiness, deep logic review and an "
    "attacker’s perspective. The findings and their resolution:",
)
make_table(
    ["#", "Finding", "Severity", "Resolution"],
    [
        ("1", "Every admin policy used using (true) — any authenticated account could "
              "write to every table", "High",
         "Fixed. admins table, is_admin(), 30 policies rewritten (migration 0003)"),
        ("2", "Storage write policies checked only the bucket, not the caller", "High",
         "Fixed. Four storage policies now also require is_admin()"),
        ("3", "Event tables accepted unlimited anonymous inserts", "Medium",
         "Fixed. Per-minute ceilings enforced by trigger (migration 0004)"),
        ("4", "Raw PostgreSQL error text displayed on the public check-in screen",
         "Medium", "Fixed. Typed failure reasons, translated by the screen"),
        ("5", "The error boundary showed raw exception messages in release builds",
         "Low", "Fixed. Raw message shown only when __DEV__"),
        ("6", "The same Mapbox token was used by the APK and the dashboard, the latter "
              "served publicly before login", "Medium",
         "Fixed. Rotated, and split into a URL-restricted dashboard token and an "
         "unrestricted mobile token"),
        ("7", "No Content Security Policy on the dashboard", "Low",
         "Fixed. CSP and HSTS added to the Vercel configuration"),
        ("8", "RECORD_AUDIO permission was merged into the manifest by a dependency",
         "Low", "Fixed. Added to blockedPermissions — the application does not record "
                "audio"),
        ("9", "Building records may hold a staff member’s name, telephone and email",
         "Accepted", "A deliberate decision, recorded rather than silently accepted. "
                     "This is contact information the university already publishes"),
        ("10", "The anonymous key is extractable from the APK", "By design",
         "Not a defect. It is public by design and constrained by row level security; "
         "this is the assumption the whole model is built on"),
    ],
    [0.8, 5.6, 2.0, 7.6],
    caption="Table 7.4 — Security audit findings and resolution",
    size=8.5,
)
para(
    "One methodological note is worth recording, because it was a mistake made during "
    "the audit itself. The first attempt to test whether the anonymous role could "
    "write to a table issued an UPDATE against a non-existent row and received a "
    "success response — which appeared to prove the write was permitted. It proved "
    "nothing. Under PostgREST, an UPDATE filtered out by a row level security policy "
    "and an UPDATE matching no row are indistinguishable; both report success having "
    "changed nothing. The valid test targets a row that genuinely exists with a "
    "payload that would violate a CHECK constraint: an empty result means the policy "
    "blocked the statement before the row was examined, while a constraint error means "
    "the policy allowed it through. The corrected test is what confirmed the policies "
    "behave as documented.",
)
page_break()

"""Generates the DSVV GPS project timeline as a Word document."""

from datetime import date, timedelta

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

START = date(2026, 8, 10)
DAYS = 30

INDIGO = "241E5C"
TEAL = "0F7A5F"
SAFFRON = "E8760C"
SKY = "1A5FA8"
VIOLET = "3A2FA0"
CLAY = "B23B2E"
LINE = "E4E2DC"
WEEKEND = "F4F3EF"

PHASES = [
    ("Phase 1 - Analysis and Design", INDIGO),
    ("Phase 2 - Admin Dashboard", TEAL),
    ("Phase 3 - Mobile Application", SAFFRON),
    ("Phase 4 - Navigation System", SKY),
    ("Phase 5 - Design Refinement", VIOLET),
    ("Phase 6 - Testing and Handover", CLAY),
]

# (task, phase index, first day, last day)  — days are 1-based
TASKS = [
    ("Requirement analysis and scope definition", 0, 1, 2),
    ("Technology selection and feasibility study", 0, 2, 3),
    ("Database schema and security design", 0, 3, 4),
    ("Admin project setup and authentication", 1, 4, 6),
    ("Building and tourist spot management", 1, 6, 9),
    ("Media upload and image pipeline", 1, 8, 10),
    ("QR code generation and print sheets", 1, 10, 11),
    ("Visitor analytics dashboard", 1, 11, 12),
    ("Dashboard deployment (Vercel)", 1, 12, 13),
    ("Mobile project setup and native build", 2, 13, 14),
    ("Campus map, search and filters", 2, 14, 16),
    ("Place detail screens and photo gallery", 2, 16, 18),
    ("Multilingual audio guide (EN/HI/SA)", 2, 18, 19),
    ("QR scanner and gate check-in", 2, 19, 20),
    ("Tourist Mode and 360 panorama", 2, 20, 21),
    ("Offline caching and map download", 2, 21, 22),
    ("Campus path mapping tools", 3, 22, 24),
    ("Routing engine and graph builder", 3, 24, 25),
    ("Turn-by-turn navigation", 3, 25, 27),
    ("UI/UX design and visual polish", 4, 26, 28),
    ("Internal testing and bug fixing", 5, 27, 29),
    ("User acceptance testing (campus users)", 5, 28, 30),
    ("Documentation and final submission", 5, 29, 30),
]

MILESTONES = [
    (4, "Design approved", "Schema, security model and technology stack signed off"),
    (13, "Admin dashboard live", "Staff can publish campus content from any browser"),
    (22, "Mobile app feature-complete", "Map, audio guide, QR scanning and offline use working"),
    (27, "Navigation complete", "Routing on the campus path network with turn-by-turn"),
    (30, "User testing complete", "Feedback incorporated and project submitted"),
]


def day_date(index):
    """Calendar date for a 1-based day number."""
    return START + timedelta(days=index - 1)


def shade(cell, hex_colour):
    element = OxmlElement("w:shd")
    element.set(qn("w:val"), "clear")
    element.set(qn("w:fill"), hex_colour)
    cell._tc.get_or_add_tcPr().append(element)


def set_borders(table):
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:color"), LINE)
        borders.append(element)
    table._tbl.tblPr.append(borders)


def write(cell, text, size=8, bold=False, colour=None, align=None):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(1)
    paragraph.paragraph_format.space_after = Pt(1)
    if align:
        paragraph.alignment = align
    run = paragraph.add_run(text)
    run.font.size = Pt(size)
    run.bold = bold
    if colour:
        run.font.color.rgb = RGBColor.from_string(colour)
    return run


def heading(document, text, size=14, space_before=14):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_before = Pt(space_before)
    paragraph.paragraph_format.space_after = Pt(6)
    run = paragraph.add_run(text)
    run.bold = True
    run.font.size = Pt(size)
    run.font.color.rgb = RGBColor.from_string(INDIGO)
    return paragraph


document = Document()

section = document.sections[0]
# A4 explicitly: python-docx defaults to US Letter, and this is submitted and
# printed in India where every printer tray holds A4.
section.orientation = WD_ORIENT.LANDSCAPE
section.page_width = Cm(29.7)
section.page_height = Cm(21.0)
for attribute in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
    setattr(section, attribute, Cm(1.2))

normal = document.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10)

# ---------------------------------------------------------------- title block
title = document.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = title.add_run("DSVV GPS - Campus Navigation System")
run.bold = True
run.font.size = Pt(20)
run.font.color.rgb = RGBColor.from_string(INDIGO)

subtitle = document.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = subtitle.add_run("Project Timeline and Gantt Chart")
run.font.size = Pt(13)
run.font.color.rgb = RGBColor.from_string(SAFFRON)

meta = document.add_paragraph()
meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
meta.paragraph_format.space_after = Pt(10)
run = meta.add_run(
    f"Duration: {DAYS} days   |   "
    f"{day_date(1).strftime('%d %B %Y')} to {day_date(DAYS).strftime('%d %B %Y')}   |   "
    "MCA Final Year Major Project"
)
run.font.size = Pt(10)
run.font.color.rgb = RGBColor.from_string("78748C")

# ------------------------------------------------------------------ the gantt
heading(document, "Gantt Chart", space_before=4)

gantt = document.add_table(rows=2 + len(TASKS), cols=1 + DAYS)
gantt.alignment = WD_TABLE_ALIGNMENT.CENTER
set_borders(gantt)

gantt.columns[0].width = Cm(6.6)
for index in range(1, DAYS + 1):
    gantt.columns[index].width = Cm(0.62)

# Header row 1 - weeks
write(gantt.cell(0, 0), "Task", size=8, bold=True)
shade(gantt.cell(0, 0), "FFFFFF")
week_starts = [1, 8, 15, 22, 29]
for number, first in enumerate(week_starts, start=1):
    last = min(first + 6, DAYS)
    merged = gantt.cell(0, first).merge(gantt.cell(0, last))
    write(merged, f"Week {number}", size=8, bold=True,
          colour="FFFFFF", align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(merged, INDIGO)

# Header row 2 - day of month
write(gantt.cell(1, 0), "Day / Date", size=7, bold=True)
for index in range(1, DAYS + 1):
    current = day_date(index)
    cell = gantt.cell(1, index)
    write(cell, str(current.day), size=7, bold=True,
          align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(cell, WEEKEND if current.weekday() == 6 else "FFFFFF")

# Task rows
for row, (name, phase, first, last) in enumerate(TASKS, start=2):
    colour = PHASES[phase][1]
    write(gantt.cell(row, 0), name, size=7.5)

    for index in range(1, DAYS + 1):
        cell = gantt.cell(row, index)
        write(cell, "", size=7)
        if first <= index <= last:
            shade(cell, colour)
        elif day_date(index).weekday() == 6:
            shade(cell, WEEKEND)

# --------------------------------------------------------------------- legend
legend = document.add_paragraph()
legend.paragraph_format.space_before = Pt(8)
for name, colour in PHASES:
    block = legend.add_run("  \u2588\u2588  ")
    block.font.color.rgb = RGBColor.from_string(colour)
    block.font.size = Pt(10)
    label = legend.add_run(f"{name}    ")
    label.font.size = Pt(8)

# ------------------------------------------------------------- schedule table
document.add_page_break()
heading(document, "Detailed Schedule", space_before=0)

schedule = document.add_table(rows=1 + len(TASKS), cols=5)
set_borders(schedule)
schedule.columns[0].width = Cm(9.0)
schedule.columns[1].width = Cm(7.0)
schedule.columns[2].width = Cm(3.6)
schedule.columns[3].width = Cm(3.6)
schedule.columns[4].width = Cm(2.4)

for column, label in enumerate(["Task", "Phase", "Start", "Finish", "Days"]):
    cell = schedule.cell(0, column)
    write(cell, label, size=9, bold=True, colour="FFFFFF")
    shade(cell, INDIGO)

for row, (name, phase, first, last) in enumerate(TASKS, start=1):
    write(schedule.cell(row, 0), name, size=9)
    write(schedule.cell(row, 1), PHASES[phase][0].split(" - ")[1], size=9,
          colour=PHASES[phase][1])
    write(schedule.cell(row, 2), day_date(first).strftime("%d %b"), size=9)
    write(schedule.cell(row, 3), day_date(last).strftime("%d %b"), size=9)
    write(schedule.cell(row, 4), str(last - first + 1), size=9,
          align=WD_ALIGN_PARAGRAPH.CENTER)

# ------------------------------------------------------------------ milestones
heading(document, "Milestones")

milestones = document.add_table(rows=1 + len(MILESTONES), cols=4)
set_borders(milestones)
milestones.columns[0].width = Cm(2.0)
milestones.columns[1].width = Cm(3.4)
milestones.columns[2].width = Cm(7.0)
milestones.columns[3].width = Cm(13.2)

for column, label in enumerate(["Day", "Date", "Milestone", "Completion criteria"]):
    cell = milestones.cell(0, column)
    write(cell, label, size=9, bold=True, colour="FFFFFF")
    shade(cell, INDIGO)

for row, (day, name, criteria) in enumerate(MILESTONES, start=1):
    write(milestones.cell(row, 0), str(day), size=9, align=WD_ALIGN_PARAGRAPH.CENTER)
    write(milestones.cell(row, 1), day_date(day).strftime("%d %b %Y"), size=9)
    write(milestones.cell(row, 2), name, size=9, bold=True)
    write(milestones.cell(row, 3), criteria, size=9)

# --------------------------------------------------------------- testing plan
document.add_page_break()
heading(document, "User Testing Plan (Days 27 - 30)", space_before=0)

intro = document.add_paragraph()
run = intro.add_run(
    "Testing runs in the final four days and overlaps development deliberately, so that "
    "defects found on the first day of testing can still be fixed before submission. "
    "Testing is carried out on the campus itself, because the features that matter most - "
    "navigation, QR scanning and offline behaviour - cannot be judged from a desk."
)
run.font.size = Pt(10)

testing = document.add_table(rows=6, cols=4)
set_borders(testing)
testing.columns[0].width = Cm(2.0)
testing.columns[1].width = Cm(6.0)
testing.columns[2].width = Cm(9.0)
testing.columns[3].width = Cm(8.6)

for column, label in enumerate(["Day", "Activity", "Participants", "What is measured"]):
    cell = testing.cell(0, column)
    write(cell, label, size=9, bold=True, colour="FFFFFF")
    shade(cell, CLAY)

TESTING = [
    ("27", "Internal testing",
     "Developer",
     "Every screen on a clean device; all QR codes scan; offline mode verified"),
    ("28", "Staff walkthrough",
     "Campus administrative staff",
     "Can staff add a building, upload photos and print QR sheets unaided"),
    ("29", "Visitor field test",
     "5-8 first-time visitors at the main gate",
     "Time to locate a named hostel; task success rate; wrong turns taken"),
    ("30", "Accessibility and review",
     "Wheelchair user; Hindi-speaking visitor",
     "Step-free routing correctness; audio guide clarity in Hindi"),
    ("30", "Fixes and sign-off",
     "Developer and project guide",
     "All critical defects closed; feedback log attached to the report"),
]

for row, (day, activity, who, measured) in enumerate(TESTING, start=1):
    write(testing.cell(row, 0), day, size=9, align=WD_ALIGN_PARAGRAPH.CENTER)
    write(testing.cell(row, 1), activity, size=9, bold=True)
    write(testing.cell(row, 2), who, size=9)
    write(testing.cell(row, 3), measured, size=9)

heading(document, "Notes on Scheduling")
for note in [
    "Tasks overlap where one can begin before the previous is finished - for example, "
    "the mobile app is set up while the dashboard is being deployed. A strictly "
    "sequential plan would not fit the work into one month.",
    "Sundays are shaded in the chart. They are kept free of new work and used as "
    "contingency for tasks that overrun.",
    "The campus path network is mapped during Phase 4. This is survey work on foot and "
    "depends on daylight and dry weather, so it is scheduled with two days of slack.",
    "User testing is scheduled before the final two days rather than on the last day, "
    "so that findings can still change the product rather than only the report.",
]:
    paragraph = document.add_paragraph(style="List Bullet")
    run = paragraph.add_run(note)
    run.font.size = Pt(10)

OUT = "C:/Users/HP2008ax/Dsvv-gps/docs/DSVV-GPS-Project-Timeline.docx"
import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
document.save(OUT)
print("saved:", OUT)
print("tasks:", len(TASKS), "| milestones:", len(MILESTONES))
print("span :", day_date(1).isoformat(), "->", day_date(DAYS).isoformat())

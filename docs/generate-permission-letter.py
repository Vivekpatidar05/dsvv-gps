"""Generates the mobile-phone permission application as a Word document."""

import os

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

INDIGO = "241E5C"
SAFFRON = "E8760C"
MUTED = "78748C"
LINE = "C9C6D6"

document = Document()

section = document.sections[0]
section.page_width = Cm(21.0)      # A4 portrait
section.page_height = Cm(29.7)
section.left_margin = Cm(2.5)
section.right_margin = Cm(2.5)
section.top_margin = Cm(2.0)
section.bottom_margin = Cm(2.0)

normal = document.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)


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


def shade(cell, hex_colour):
    element = OxmlElement("w:shd")
    element.set(qn("w:val"), "clear")
    element.set(qn("w:fill"), hex_colour)
    cell._tc.get_or_add_tcPr().append(element)


def borders(table, colour=LINE, size="4"):
    tbl_borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:color"), colour)
        tbl_borders.append(element)
    table._tbl.tblPr.append(tbl_borders)


def cell_text(cell, text, size=10, bold=False, colour=None, align=None,
              italic=False):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(3)
    paragraph.paragraph_format.space_after = Pt(3)
    if align:
        paragraph.alignment = align
    run = paragraph.add_run(text)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if colour:
        run.font.color.rgb = RGBColor.from_string(colour)


# ============================================================== the application
para("To,", after=0)
para("The Head of Department,", after=0)
para("Department of Computer Science,", after=0)
para("Dev Sanskriti Vishwavidyalaya,", after=0)
para("Haridwar, Uttarakhand", after=10)

para("Date: __________________", after=14)

subject = document.add_paragraph()
subject.paragraph_format.space_after = Pt(14)
run = subject.add_run("Subject: ")
run.bold = True
run.font.size = Pt(11)
run = subject.add_run(
    "Permission to use personal mobile phone within campus for Major Project testing"
)
run.bold = True
run.font.size = Pt(11)
run.font.color.rgb = RGBColor.from_string(INDIGO)

para("Respected Sir/Madam,", after=10)

para(
    "I, ______________________________, a final-year student of Master of Computer "
    "Applications (Roll No. ____________), am developing my Major Project titled "
    "\u201cDSVV GPS \u2013 Campus Navigation and Tourist Guide System\u201d under the "
    "guidance of ______________________________.",
    after=10,
)

para(
    "The project is an Android mobile application that helps visitors, guests and new "
    "students find their way around the university\u2019s 93-acre campus. It provides a live "
    "campus map with every building marked, walking navigation along the university\u2019s own "
    "internal footpaths, an audio guide in English, Hindi and Sanskrit, and QR code "
    "signboards that open information about a building when scanned. A separate web "
    "dashboard allows university staff to update this information themselves, without "
    "any technical assistance.",
    after=10,
)

para(
    "I therefore request your kind permission to carry and use my personal mobile phone "
    "within the campus premises for the purpose of testing this application. A mobile "
    "phone is not incidental to this project \u2013 it is the device on which the software "
    "runs, and the following features cannot be verified by any other means:",
    after=10,
)

# ------------------------------------------------------------- justification
REASONS = [
    ("Campus map and live location",
     "Uses the phone\u2019s GPS receiver. Position accuracy can only be checked by walking "
     "to each building and comparing the map with the actual location."),
    ("Walking navigation",
     "The route, remaining distance and direction update as the user moves, so it must "
     "be followed on foot from one building to another."),
    ("QR code scanning",
     "Uses the rear camera. The QR codes are printed on physical signboards placed at "
     "buildings around the campus."),
    ("Camera direction guide",
     "Uses the magnetometer (compass) together with the camera to point an arrow towards "
     "the selected destination."),
    ("Multilingual audio guide",
     "Uses the phone\u2019s built-in text-to-speech engine to read descriptions aloud in "
     "English, Hindi and Sanskrit."),
    ("Offline operation",
     "The application is designed to work without internet. This must be tested in the "
     "parts of the campus where the mobile signal is weak."),
    ("Campus path surveying",
     "Internal footpaths are absent from public map data. Recording them requires walking "
     "each path while the phone logs the GPS track."),
]

table = document.add_table(rows=1 + len(REASONS), cols=2)
borders(table)
table.columns[0].width = Cm(5.2)
table.columns[1].width = Cm(10.8)

cell_text(table.cell(0, 0), "Feature under test", bold=True, colour="FFFFFF")
cell_text(table.cell(0, 1), "Why a mobile phone is required", bold=True, colour="FFFFFF")
shade(table.cell(0, 0), INDIGO)
shade(table.cell(0, 1), INDIGO)

for row, (feature, reason) in enumerate(REASONS, start=1):
    cell_text(table.cell(row, 0), feature, size=9.5, bold=True)
    cell_text(table.cell(row, 1), reason, size=9.5)

para(after=10)

para(
    "I assure you that the phone will be used solely for the purpose of project testing "
    "and for no other reason. It will not be used inside classrooms, the library, "
    "examination halls or any restricted area, and it will remain switched off at all "
    "other times. I will carry my identity card while testing and will willingly show "
    "the application to any faculty member or member of the security staff who asks.",
    after=10,
)

para(
    "I request permission for the period from ______________ to ______________, "
    "during college hours only.",
    after=10,
)

para(
    "As advised by you, screenshots of the working application are enclosed with this "
    "application as evidence of the present status of the project.",
    after=10,
)

para("I shall be grateful for your kind approval.", after=14)

para("Thanking you,", after=16)

para("Yours faithfully,", after=28)

para("______________________________", after=0)
para("Name: ______________________________", after=0, size=10)
para("Roll No.: ___________________________", after=0, size=10)
para("Course: MCA (Final Year)", after=0, size=10)
para("Mobile No.: _________________________", after=0, size=10)

para(after=10)
enclosure = document.add_paragraph()
run = enclosure.add_run("Enclosure: ")
run.bold = True
run.font.size = Pt(10)
run = enclosure.add_run("Screenshots of the application (Annexure \u2013 A)")
run.font.size = Pt(10)

# ================================================================ screenshots
document.add_page_break()

para("Annexure \u2013 A", size=15, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER,
     colour=INDIGO, after=2)
para("Screenshots of the DSVV GPS Application", size=12,
     align=WD_ALIGN_PARAGRAPH.CENTER, colour=SAFFRON, after=14)

SHOTS = [
    ("Figure 1", "Campus map",
     "Buildings and heritage sites shown as colour-coded markers, with search and "
     "category filters."),
    ("Figure 2", "Buildings list",
     "The whole campus as a searchable list, sorted by distance from the user."),
    ("Figure 3", "Building details",
     "Photographs, description, opening hours and the multilingual audio guide."),
    ("Figure 4", "Walking navigation",
     "Route drawn on the map with distance, walking time and turn-by-turn directions."),
    ("Figure 5", "QR code scanner",
     "Scanning the QR code on a campus signboard to open that building directly."),
    ("Figure 6", "Admin dashboard",
     "The web dashboard used by university staff to manage campus information."),
]

for index in range(0, len(SHOTS), 2):
    row_shots = SHOTS[index:index + 2]

    grid = document.add_table(rows=2, cols=len(row_shots))
    grid.columns[0].width = Cm(7.8)
    if len(row_shots) > 1:
        grid.columns[1].width = Cm(7.8)

    for column, (label, title, caption) in enumerate(row_shots):
        box = grid.cell(0, column)
        box.width = Cm(7.8)
        borders(grid, colour=LINE)

        box.text = ""
        placeholder = box.paragraphs[0]
        placeholder.alignment = WD_ALIGN_PARAGRAPH.CENTER
        placeholder.paragraph_format.space_before = Pt(46)
        placeholder.paragraph_format.space_after = Pt(46)
        run = placeholder.add_run(f"[ Paste {label} here ]")
        run.font.size = Pt(10)
        run.italic = True
        run.font.color.rgb = RGBColor.from_string(MUTED)

        caption_cell = grid.cell(1, column)
        caption_cell.text = ""
        caption_para = caption_cell.paragraphs[0]
        caption_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        caption_para.paragraph_format.space_after = Pt(10)
        run = caption_para.add_run(f"{label}: {title}\n")
        run.bold = True
        run.font.size = Pt(9.5)
        run = caption_para.add_run(caption)
        run.font.size = Pt(8.5)
        run.font.color.rgb = RGBColor.from_string(MUTED)

    para(after=8)

OUT = "C:/Users/HP2008ax/Dsvv-gps/docs/Mobile-Phone-Permission-Application.docx"
os.makedirs(os.path.dirname(OUT), exist_ok=True)
document.save(OUT)
print("saved:", OUT)
print("justification rows:", len(REASONS), "| screenshot slots:", len(SHOTS))

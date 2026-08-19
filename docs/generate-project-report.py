"""Generates the full DSVV GPS project report as a Word document."""

import os
from datetime import date, timedelta

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

START = date(2026, 8, 10)
DAYS = 30

INDIGO = "241E5C"
SAFFRON = "E8760C"
TEAL = "0F7A5F"
SKY = "1A5FA8"
VIOLET = "3A2FA0"
CLAY = "B23B2E"
MUTED = "78748C"
LINE = "D8D5E0"
WEEKEND = "F4F3EF"

PHASES = [
    ("Analysis and Design", INDIGO),
    ("Admin Dashboard", TEAL),
    ("Mobile Application", SAFFRON),
    ("Navigation System", SKY),
    ("Design Refinement", VIOLET),
    ("Testing and Handover", CLAY),
]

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

document = Document()
normal = document.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)


def portrait(section):
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    for side in ("left_margin", "right_margin"):
        setattr(section, side, Cm(2.2))
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(2.0)


def landscape(section):
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width = Cm(29.7)
    section.page_height = Cm(21.0)
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(1.3))


portrait(document.sections[0])


def para(text="", size=11, bold=False, align=None, before=0, after=6,
         colour=None, italic=False, style=None):
    paragraph = document.add_paragraph(style=style)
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
    paragraph.paragraph_format.space_before = Pt(18)
    paragraph.paragraph_format.space_after = Pt(8)
    run = paragraph.add_run(f"{number}.  {text}")
    run.bold = True
    run.font.size = Pt(15)
    run.font.color.rgb = RGBColor.from_string(INDIGO)


def h2(text):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_before = Pt(12)
    paragraph.paragraph_format.space_after = Pt(5)
    run = paragraph.add_run(text)
    run.bold = True
    run.font.size = Pt(12)
    run.font.color.rgb = RGBColor.from_string(SAFFRON)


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


def cell_text(cell, text, size=9.5, bold=False, colour=None, align=None):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(2)
    paragraph.paragraph_format.space_after = Pt(2)
    if align:
        paragraph.alignment = align
    run = paragraph.add_run(text)
    run.font.size = Pt(size)
    run.bold = bold
    if colour:
        run.font.color.rgb = RGBColor.from_string(colour)


def make_table(headers, rows, widths, header_colour=INDIGO, size=9.5):
    table = document.add_table(rows=1 + len(rows), cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    borders(table)
    for index, width in enumerate(widths):
        table.columns[index].width = Cm(width)
    for column, label in enumerate(headers):
        cell_text(table.cell(0, column), label, size=size, bold=True, colour="FFFFFF")
        shade(table.cell(0, column), header_colour)
    for row_index, row in enumerate(rows, start=1):
        for column, value in enumerate(row):
            cell_text(table.cell(row_index, column), value, size=size)
    para(after=4)
    return table


def day_date(index):
    return START + timedelta(days=index - 1)


# ==================================================================== COVER
for _ in range(4):
    para(after=0)

para("DSVV GPS", size=34, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER,
     colour=INDIGO, after=2)
para("Campus Navigation and Tourist Guide System",
     size=16, align=WD_ALIGN_PARAGRAPH.CENTER, colour=SAFFRON, after=24)
para("Project Report", size=15, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, colour=MUTED, after=40)

para("Dev Sanskriti Vishwavidyalaya, Haridwar", size=13,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para("Master of Computer Applications \u2013 Final Year Major Project",
     size=11, align=WD_ALIGN_PARAGRAPH.CENTER, colour=MUTED, after=40)

cover = make_table(
    ["Field", "Detail"],
    [
        ("Student name", "______________________________"),
        ("Roll number", "______________________________"),
        ("Project guide", "______________________________"),
        ("Duration", f"{DAYS} days  \u2013  "
                     f"{day_date(1).strftime('%d %B %Y')} to {day_date(DAYS).strftime('%d %B %Y')}"),
        ("Platform", "Android mobile application and web dashboard"),
        ("Submitted on", "______________________________"),
    ],
    [4.5, 12.1],
)

document.add_page_break()

# ============================================================== 1. OVERVIEW
h1(1, "Project Overview")

para(
    "Dev Sanskriti Vishwavidyalaya occupies a campus of roughly 93 acres. A visitor "
    "arriving at the main gate \u2014 a guest, a parent, a candidate for admission, or a "
    "student on their first day \u2014 has no reliable way of finding a particular hostel, "
    "department or temple. Printed boards are fixed to one location, and asking for "
    "directions depends on finding somebody who knows.",
)
para(
    "Public mapping services do not solve this. A survey of OpenStreetMap data within "
    "700 metres of the campus centre returned 129 mapped ways, of which not one was a "
    "footpath. Because commercial walking directions are built on that data, a request "
    "to walk between two campus buildings is routed out onto the public road and back \u2014 "
    "in one measured case, 1.67 kilometres to cover a distance of roughly 500 metres.",
)
para(
    "DSVV GPS addresses this with a mobile application for visitors and a web dashboard "
    "for university staff, backed by the university\u2019s own map of its internal footpaths. "
    "A visitor can find any building, hear its description read aloud in English, Hindi "
    "or Sanskrit, scan a QR code on a signboard to open that place directly, and be "
    "guided to it along the paths people actually walk. Staff can add or change any of "
    "this from a browser, without a developer and without releasing a new version of "
    "the application.",
)

h2("Problem Statement")
for item in [
    "A 93-acre campus with no wayfinding system for visitors who do not already know it.",
    "Commercial map data contains none of the campus\u2019s internal footpaths, so ordinary "
    "navigation applications route pedestrians onto public roads.",
    "Campus information \u2014 timings, contact numbers, photographs \u2014 changes over time, and "
    "any solution requiring a developer to update it will fall out of date.",
    "Heritage and spiritual sites carry practical rules such as dress code and "
    "photography restrictions that a visitor needs before setting out, not on arrival.",
]:
    bullet(item)

h2("Objectives")
for item in [
    "Provide a searchable map of every building and heritage site on campus.",
    "Guide a visitor on foot along the university\u2019s own footpaths, not public roads.",
    "Narrate each location in English, Hindi and Sanskrit using on-device speech.",
    "Allow any place to be opened instantly by scanning a QR code on its signboard.",
    "Let university staff manage all content themselves through a web dashboard.",
    "Work without an internet connection once the campus data has been downloaded.",
    "Record anonymous visitor statistics without collecting any personal information.",
    "Operate entirely within the free tiers of the services used, with no recurring cost "
    "during the project period.",
]:
    bullet(item)

h2("Scope")
make_table(
    ["Included in this project", "Deliberately excluded"],
    [
        ("Android mobile application for visitors",
         "iOS release (the codebase supports it; not built or tested)"),
        ("Web dashboard for staff, deployed publicly",
         "Integration with the university ERP or student records"),
        ("Outdoor navigation across the campus",
         "Indoor navigation within building floors"),
        ("Anonymous visitor counting and analytics",
         "User accounts, logins or profiles for visitors"),
        ("Campus footpath mapping and routing",
         "Vehicle routing or parking guidance"),
    ],
    [8.3, 8.3],
)

document.add_page_break()

# ========================================================== 2. TECHNOLOGY
h1(2, "Technology Stack")

para(
    "Every component was chosen to run within a free tier and to remain maintainable by "
    "a small team after the project is handed over.",
)

make_table(
    ["Layer", "Technology", "Reason for the choice"],
    [
        ("Mobile application", "React Native with Expo (SDK 57)",
         "One codebase for Android and iOS; a team that changes hands cannot maintain two."),
        ("Web dashboard", "React, Vite, TypeScript, Tailwind CSS",
         "Fast build tooling and type safety from database to interface."),
        ("Database", "Supabase (PostgreSQL)",
         "Managed PostgreSQL with row level security enforced by the database itself."),
        ("Media storage", "Supabase Storage",
         "Same authentication as the database, so upload permission needs no second system."),
        ("Maps", "Mapbox GL",
         "Satellite imagery for path tracing; generous free tier; replaceable with MapLibre."),
        ("Routing", "Custom graph, Dijkstra, on-device",
         "No public data exists for campus paths, and this needs no server, quota or signal."),
        ("Audio guide", "expo-speech (on-device)",
         "Free and unlimited; works with no internet connection."),
        ("Dashboard hosting", "Vercel",
         "Automatic deployment on every push to the repository."),
        ("Mobile builds", "EAS Build with over-the-air updates",
         "30 free builds a month; most changes ship without a new installation."),
    ],
    [3.4, 4.6, 8.6],
)

h2("System Architecture")
para(
    "Three parts share one database. Staff write through the dashboard; visitors read "
    "through the mobile application; the database itself decides who may do what.",
)
make_table(
    ["Component", "Users", "Responsibility"],
    [
        ("Admin dashboard (web)", "University staff, signed in",
         "Create and edit buildings, spots, photographs, QR codes and footpaths."),
        ("Supabase (PostgreSQL + Storage)", "\u2014",
         "Stores all content and media; enforces access rules through row level security."),
        ("Mobile application (Android)", "Visitors, anonymous",
         "Reads published content, guides the visitor, records anonymous statistics."),
    ],
    [5.0, 4.6, 7.0],
)

document.add_page_break()

# ============================================================== 3. MODULES
h1(3, "Modules and Features")

h2("3.1  Admin Dashboard")
for item in [
    "Secure sign-in. Public registration is disabled; accounts are created by hand.",
    "Building management with a map-based location picker \u2014 coordinates are placed by "
    "clicking the map, never typed, because a mistyped digit places a hostel in the sea.",
    "Tourist spot management including spiritual significance, dress code, best visiting "
    "time and photography rules.",
    "Photography spot management for locations worth photographing.",
    "Drag-and-drop photograph upload. Images are compressed in the browser to roughly "
    "200 KB from originals of 4\u20138 MB, with a smaller thumbnail generated automatically.",
    "Narration editor with separate English, Hindi and Sanskrit scripts and an audio "
    "preview, so the author hears the guide before publishing it.",
    "QR Centre generating a code for every location, printable six to an A4 sheet, plus "
    "a separate gate check-in code.",
    "Campus path editor for tracing footpaths over satellite imagery.",
    "Analytics showing visitor numbers, peak hours and the most viewed buildings.",
]:
    bullet(item)

h2("3.2  Mobile Application")
for item in [
    "Campus map with colour-coded markers, search and category filters.",
    "Complete building list, ordered by distance from the visitor.",
    "Detail screens with a photograph gallery, facts and a 360-degree panorama viewer.",
    "Audio guide in three languages that begins automatically on arrival and can be "
    "switched off for use inside temples.",
    "Walking navigation along campus footpaths, with a following map and turn-by-turn "
    "directions.",
    "Camera guide showing an arrow towards the destination, for short distances where a "
    "route is unnecessary.",
    "QR scanner for the signboards placed around the campus.",
    "Gate check-in that counts an arrival anonymously, with a one-hour limit per device "
    "so one visitor is not counted twice.",
    "Tourist Mode listing heritage sites with distance, dress code and photography rules.",
    "Offline operation: campus data and map tiles are stored on the device.",
]:
    bullet(item)

h2("3.3  Campus Path Network")
para(
    "This module exists because the data required did not. Staff trace the campus "
    "footpaths as lines over satellite imagery, or walk them while the application "
    "records the GPS track. The mobile application converts those lines into a routing "
    "graph on the device: points within six metres of one another are treated as the "
    "same junction, so crossings form themselves and nobody has to place nodes by hand.",
)
para(
    "Routing is performed by Dijkstra\u2019s algorithm on that graph. At campus scale this "
    "takes a fraction of a millisecond, requires no server, consumes no external quota "
    "and works with no mobile signal. Paths marked as containing steps are excluded when "
    "a step-free route is requested, which turns a simple flag into wheelchair routing.",
)

document.add_page_break()

# ============================================================== 4. DATABASE
h1(4, "Database Design")

para(
    "Seven tables, one aggregated view and three functions. Every table has row level "
    "security enabled, so permission is enforced by PostgreSQL rather than by the "
    "applications that connect to it.",
)

make_table(
    ["Table", "Holds", "Anonymous visitor may"],
    [
        ("buildings", "Hostels, academic blocks, offices, facilities", "Read published rows"),
        ("tourist_spots", "Temples, heritage sites, gardens, research centres", "Read published rows"),
        ("photo_spots", "Recommended photography locations", "Read published rows"),
        ("campus_paths", "Traced footpath geometry and surface flags", "Read published rows"),
        ("path_recordings", "GPS traces awaiting review by staff", "Insert only"),
        ("visitor_checkins", "Anonymous arrivals from the gate QR code", "Insert only"),
        ("building_views", "Anonymous record of a building being opened", "Insert only"),
    ],
    [4.0, 7.4, 5.2],
)

h2("Security Model")
for item in [
    "Visitors are never asked to register or sign in. The application connects with a "
    "publishable key whose powers are defined entirely by database policy.",
    "That key may read published content and add a check-in or a view. It cannot read "
    "the statistics back, edit anything, or see unpublished records.",
    "Staff accounts are created manually; public sign-up is switched off.",
    "Photographs are publicly readable by address but may only be written by a signed-in "
    "member of staff.",
    "GPS traces recorded in the field are proposals. A member of staff reviews and "
    "publishes them, so the anonymous application cannot alter campus navigation.",
    "No name, telephone number, device identifier or account is stored at any point.",
]:
    bullet(item)

document.add_page_break()

# ========================================================= 5. ACHIEVEMENTS
h1(5, "Key Technical Contributions")

make_table(
    ["Contribution", "Problem it solves"],
    [
        ("Campus footpath routing engine",
         "Public map data contains no paths inside the campus, so commercial navigation "
         "sends pedestrians onto the public road. The university now carries its own "
         "network and routes on it."),
        ("Offline-first architecture",
         "Mobile signal is unreliable across a large campus. Content is cached on the "
         "device and map tiles can be downloaded in advance, so the application works "
         "with no connection at all."),
        ("Step-free routing",
         "A path marked as containing steps is excluded from wheelchair routes, making "
         "accessibility a routing decision rather than a note in a description."),
        ("Multilingual narration",
         "Descriptions are split for speech on sentence boundaries including the "
         "Devanagari danda, so Hindi and Sanskrit narration is not cut mid-phrase."),
        ("Map-matched navigation",
         "The moving marker is projected onto the route and animated between satellite "
         "fixes, so it follows the path smoothly instead of jumping."),
        ("QR deep linking",
         "A printed signboard opens the exact building in the application, connecting "
         "physical campus signage to digital content."),
        ("Over-the-air updates",
         "Corrections and improvements reach installed devices without rebuilding or "
         "redistributing the application."),
    ],
    [4.8, 11.8],
)

# ============================================================== TIMELINE
gantt_section = document.add_section(WD_SECTION.NEW_PAGE)
landscape(gantt_section)

h1(6, "Project Timeline")
para(
    f"The project ran for {DAYS} days, from {day_date(1).strftime('%d %B %Y')} to "
    f"{day_date(DAYS).strftime('%d %B %Y')}. Tasks overlap where one could begin before "
    "the previous finished; a strictly sequential plan would not fit this scope into a "
    "month. Sundays, shaded in the chart, are kept free and used as contingency.",
    size=10,
)

gantt = document.add_table(rows=2 + len(TASKS), cols=1 + DAYS)
gantt.alignment = WD_TABLE_ALIGNMENT.CENTER
borders(gantt)
gantt.columns[0].width = Cm(6.6)
for index in range(1, DAYS + 1):
    gantt.columns[index].width = Cm(0.62)

cell_text(gantt.cell(0, 0), "Task", size=8, bold=True)
shade(gantt.cell(0, 0), "FFFFFF")
for number, first in enumerate([1, 8, 15, 22, 29], start=1):
    last = min(first + 6, DAYS)
    merged = gantt.cell(0, first).merge(gantt.cell(0, last))
    cell_text(merged, f"Week {number}", size=8, bold=True, colour="FFFFFF",
              align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(merged, INDIGO)

cell_text(gantt.cell(1, 0), "Day / Date", size=7, bold=True)
for index in range(1, DAYS + 1):
    current = day_date(index)
    cell = gantt.cell(1, index)
    cell_text(cell, str(current.day), size=7, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    shade(cell, WEEKEND if current.weekday() == 6 else "FFFFFF")

for row, (name, phase, first, last) in enumerate(TASKS, start=2):
    cell_text(gantt.cell(row, 0), name, size=7.5)
    for index in range(1, DAYS + 1):
        cell = gantt.cell(row, index)
        cell_text(cell, "", size=7)
        if first <= index <= last:
            shade(cell, PHASES[phase][1])
        elif day_date(index).weekday() == 6:
            shade(cell, WEEKEND)

legend = document.add_paragraph()
legend.paragraph_format.space_before = Pt(8)
for name, colour in PHASES:
    block = legend.add_run("  \u2588\u2588  ")
    block.font.color.rgb = RGBColor.from_string(colour)
    block.font.size = Pt(10)
    label = legend.add_run(f"{name}    ")
    label.font.size = Pt(8)

# ---------------------------------------------------- schedule + milestones
back = document.add_section(WD_SECTION.NEW_PAGE)
portrait(back)

h1(7, "Detailed Schedule")
make_table(
    ["Task", "Phase", "Start", "Finish", "Days"],
    [
        (name, PHASES[phase][0], day_date(first).strftime("%d %b"),
         day_date(last).strftime("%d %b"), str(last - first + 1))
        for name, phase, first, last in TASKS
    ],
    [6.6, 4.0, 2.0, 2.0, 1.4],
    size=8.5,
)

h1(8, "Milestones")
make_table(
    ["Day", "Date", "Milestone", "Completion criteria"],
    [
        (str(day), day_date(day).strftime("%d %b %Y"), name, criteria)
        for day, name, criteria in MILESTONES
    ],
    [1.4, 2.6, 4.4, 8.2],
    size=9,
)

document.add_page_break()

# =============================================================== 9. TESTING
h1(9, "Testing Plan")
para(
    "Testing occupies the final four days and overlaps development deliberately, so that "
    "problems found on the first day of testing can still be corrected before submission. "
    "It is carried out on the campus itself, because navigation, QR scanning and offline "
    "behaviour cannot be judged from a desk.",
)

make_table(
    ["Day", "Activity", "Participants", "What is measured"],
    [
        ("27", "Internal testing", "Developer",
         "Every screen on a clean device; all QR codes scan; offline mode verified"),
        ("28", "Staff walkthrough", "Administrative staff",
         "Whether staff can add a building and print QR sheets unaided"),
        ("29", "Visitor field test", "5\u20138 first-time visitors at the gate",
         "Time taken to reach a named hostel; success rate; wrong turns"),
        ("30", "Accessibility review", "Wheelchair user; Hindi speaker",
         "Correctness of step-free routing; clarity of Hindi narration"),
        ("30", "Fixes and sign-off", "Developer and project guide",
         "All critical defects closed; feedback log attached to the report"),
    ],
    [1.4, 3.4, 5.0, 6.8],
    header_colour=CLAY,
)

# ========================================================== 10. DEPLOYMENT
h1(10, "Deployment and Maintenance")

h2("Deployment")
for item in [
    "The dashboard is hosted on Vercel and redeploys automatically whenever changes are "
    "pushed to the repository.",
    "The mobile application is distributed as an installable Android package, and can be "
    "published to Google Play for automatic updates.",
    "Content changes \u2014 buildings, photographs, timings, paths \u2014 appear in the "
    "application immediately and require no release.",
    "Corrections to the application itself are delivered over the air; only changes "
    "involving new device features require a new installation.",
]:
    bullet(item)

h2("Expected Running Costs")
make_table(
    ["Service", "Free allowance", "Cost if exceeded"],
    [
        ("Supabase (database and storage)", "500 MB data, 1 GB media, 5 GB transfer monthly",
         "Approximately USD 25 per month"),
        ("Mapbox (maps and imagery)", "50,000 map loads monthly", "Metered beyond the allowance"),
        ("Vercel (dashboard hosting)", "Sufficient for this workload", "None expected"),
        ("EAS (application builds)", "30 builds monthly", "None expected"),
        ("Google Play registration", "\u2014", "One-time fee of approximately INR 2,000"),
    ],
    [5.0, 6.6, 5.0],
    header_colour=TEAL,
)

h2("Ongoing Maintenance")
for item in [
    "Content is maintained by university staff through the dashboard and requires no "
    "technical assistance.",
    "The development framework releases a major version roughly once a year; keeping "
    "current requires an estimated two to four days of work annually.",
    "Android periodically raises the minimum requirements for installable applications, "
    "which requires a rebuild.",
    "The application signing credentials must be held in a university account rather "
    "than a personal one, otherwise future updates become impossible.",
    "Written handover documentation is essential, as the greatest long-term risk to a "
    "student-built system is the departure of the student who built it.",
]:
    bullet(item)

document.add_page_break()

# ============================================================ 11. FUTURE
h1(11, "Future Scope and Scalability")

para(
    "The system was designed so that the parts most likely to grow \u2014 content, campus "
    "coverage and the number of users \u2014 can grow without redevelopment. The following "
    "extensions are possible on the existing foundation.",
)

h2("Near-term Extensions")
make_table(
    ["Enhancement", "Description"],
    [
        ("Complete path coverage",
         "Extend the traced footpath network across the entire campus, including "
         "secondary and garden paths."),
        ("Building entrance points",
         "Record the doorway of each building so a route ends at the entrance rather "
         "than the nearest path."),
        ("Event notifications",
         "Alert visitors to programmes, yagya timings and ceremonies taking place during "
         "their visit."),
        ("Multiple gate check-in",
         "Separate QR codes for each entrance, giving footfall figures per gate."),
        ("iOS release",
         "The application is already written for both platforms; releasing on iPhone "
         "requires build and testing effort only."),
        ("Contribution to OpenStreetMap",
         "Publishing the traced footpaths would benefit every mapping service, not only "
         "this application."),
    ],
    [4.8, 11.8],
    header_colour=SKY,
)

h2("Longer-term Possibilities")
make_table(
    ["Enhancement", "Description"],
    [
        ("Indoor navigation",
         "Floor plans and room-level guidance inside large academic blocks and "
         "administrative buildings."),
        ("Live crowd information",
         "The anonymous check-in and view data already collected could indicate which "
         "areas are busy at a given hour."),
        ("Campus shuttle tracking",
         "Live position of campus transport, using the same map and path network."),
        ("Multi-campus support",
         "The data model is not specific to one site; additional campuses could be "
         "added under the same system."),
        ("Voice search",
         "Speaking the name of a building instead of typing it, useful for visitors "
         "less comfortable with typing in English."),
        ("Integration with university systems",
         "Linking departments and staff directories to the buildings that house them."),
        ("Augmented reality guidance",
         "Extending the existing camera guide with markers overlaid on the live view."),
    ],
    [4.8, 11.8],
    header_colour=VIOLET,
)

h2("Scalability Considerations")
for item in [
    "Routing is performed on the device, so the number of simultaneous users does not "
    "affect any server. A thousand visitors navigating at once costs nothing additional.",
    "Photographs are compressed and served with long cache lifetimes, and thumbnails are "
    "used wherever a full image is unnecessary, which keeps data transfer low as content "
    "grows.",
    "The mapping provider is used through a single module, so it could be replaced with "
    "an open-source alternative if licensing or pricing changed.",
    "The database is standard PostgreSQL and could be moved to university-managed "
    "infrastructure without changing the applications.",
    "Growth in visitor numbers is the most likely reason to move beyond the free tier; "
    "the cost of doing so is modest and predictable.",
]:
    bullet(item)

# =========================================================== 12. CONCLUSION
h1(12, "Conclusion")
para(
    "DSVV GPS provides a complete answer to campus wayfinding: a visitor arriving at the "
    "gate can find any building, understand its significance in their own language, and "
    "be guided there along the paths the university actually uses. Staff retain control "
    "of the information without depending on a developer.",
)
para(
    "The element that distinguishes the project technically is the campus path network. "
    "Commercial mapping does not cover the interiors of institutions, and rather than "
    "accept incorrect routing, the system carries its own map of the campus and performs "
    "its own routing on the device. That approach costs nothing to operate, functions "
    "without a network connection, and can be maintained by the university itself.",
)
para(
    "The system is built entirely on free service tiers, deployed, and documented for "
    "handover, so that it can continue to serve the university well beyond the period of "
    "this project.",
)

OUT = "C:/Users/HP2008ax/Dsvv-gps/docs/DSVV-GPS-Project-Report.docx"
os.makedirs(os.path.dirname(OUT), exist_ok=True)
document.save(OUT)
print("saved:", OUT)
print("sections:", len(document.sections), "| tables:", len(document.tables))

"""Generates the DSVV GPS campus office handover guide as a Word document.

Written for the university staff who will keep the app current after the
project is submitted, not for a developer. Every instruction names a real
control in the admin dashboard, and nothing in it requires writing code.
"""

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

document = Document()
normal = document.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)

section = document.sections[0]
section.orientation = WD_ORIENT.PORTRAIT
section.page_width = Cm(21.0)
section.page_height = Cm(29.7)
section.left_margin = Cm(2.2)
section.right_margin = Cm(2.2)
section.top_margin = Cm(2.0)
section.bottom_margin = Cm(2.0)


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


def step(number, text, size=10.5):
    """A numbered instruction. Written manually rather than with Word's own
    list numbering, which restarts unpredictably across a long document."""
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.left_indent = Cm(0.9)
    paragraph.paragraph_format.first_line_indent = Cm(-0.9)
    paragraph.paragraph_format.space_after = Pt(5)
    paragraph.paragraph_format.line_spacing = 1.15
    marker = paragraph.add_run(f"{number}.   ")
    marker.bold = True
    marker.font.size = Pt(size)
    marker.font.color.rgb = RGBColor.from_string(SAFFRON)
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
        if row_index % 2 == 0:
            for column in range(len(headers)):
                shade(table.cell(row_index, column), TINT)
    para(after=4)
    return table


def callout(text):
    """A single-cell shaded table, used where the reader must not skim."""
    table = document.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.columns[0].width = Cm(16.6)
    borders(table, SAFFRON)
    cell = table.cell(0, 0)
    shade(cell, "FFF2E4")
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(4)
    paragraph.paragraph_format.space_after = Pt(4)
    paragraph.paragraph_format.line_spacing = 1.15
    run = paragraph.add_run(text)
    run.font.size = Pt(10)
    para(after=6)


# ---------------------------------------------------------------- cover

para(after=60)
para("DSVV GPS", size=11, bold=True, colour=SAFFRON, align=WD_ALIGN_PARAGRAPH.CENTER,
     after=2)
para("Campus Office Handbook", size=26, bold=True, colour=INDIGO,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
para("Keeping the campus navigation app current", size=13, colour=MUTED,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=30)

para("Dev Sanskriti Vishwavidyalaya, Haridwar", size=11.5, bold=True,
     align=WD_ALIGN_PARAGRAPH.CENTER, after=3)
para("For campus office staff — no technical knowledge required", size=10.5,
     colour=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER, after=40)

callout(
    "This handbook covers everything the university will normally want to change: "
    "adding buildings, writing audio guides in English, Hindi and Sanskrit, tracing "
    "footpaths, and printing QR signboards. None of it requires a developer, and none "
    "of it requires the app to be reinstalled."
)

document.add_page_break()

# ------------------------------------------------- 1. the one rule

h1(1, "The one rule to remember")

para(
    "Every change to DSVV GPS is one of three kinds. Knowing which kind you are making "
    "tells you immediately who has to do what, and how long it takes to reach visitors.",
    size=10.5, after=8,
)

make_table(
    ["Kind of change", "Who does it", "Visitors see it"],
    [
        ["Campus information",
         "You, in the admin dashboard. Buildings, tourist spots, photos, descriptions, "
         "footpaths, opening hours.",
         "Within a minute"],
        ["App improvement",
         "A developer, sending a wireless update. New screens, design changes, bug fixes.",
         "Second time they open the app"],
        ["New app version",
         "A developer, submitting to the Play Store. Only for the app icon, permissions, "
         "or the yearly Android update.",
         "Hours to a few days"],
    ],
    widths=[4.0, 8.6, 4.0],
)

callout(
    "Everything in this handbook is the first kind. Adding a new hostel, writing a "
    "Sanskrit narration or tracing a new walkway does not involve the app being rebuilt, "
    "resubmitted or reinstalled. You fill in a web form, and phones across campus have "
    "it moments later."
)

# ------------------------------------------------- 2. signing in

h1(2, "Signing in")

step(1, "Open the dashboard address in any web browser on a computer. Write the address "
        "in the record sheet at the end of this handbook so it is never lost.")
step(2, "Enter the office email address and password, then choose Sign in.")
step(3, "The menu on the left lists everything you can manage: Dashboard, Buildings, "
        "Tourist spots, Photo spots, Campus paths, QR Centre and Analytics.")

callout(
    "Accounts are created by a developer, not from the sign-in screen. There is "
    "deliberately no public sign-up — that is what prevents anyone on the internet "
    "editing the campus map. When a staff member joins or leaves, ask the developer to "
    "add or remove their account."
)

# ------------------------------------------------- 3. adding a building

h1(3, "Adding a building")

para(
    "The longest task in this handbook, and still about ten minutes. Only the name, "
    "category and location are required — you can save a basic entry now and enrich it "
    "later as photographs and descriptions are gathered.",
    size=10.5, after=8,
)

h2("Step by step")

step(1, "Go to Buildings and choose Add building. The form is grouped into sections: "
        "Basics, Location, Narration, Photos, Details and Visibility.")
step(2, "Basics — enter the Name exactly as it appears on the campus signboard. Visitors "
        "search using what they can see in front of them.")
step(3, "The Web address (slug) fills itself in from the name. Leave it as it is unless "
        "you have a reason to change it: it is the address used by the QR code, and "
        "changing it later stops any signboard already printed from working.")
step(4, "Choose a Category. This sets the colour of the pin on the map, so it is worth "
        "getting right — academic, hostel, temple, admin, sports or facility.")
step(5, "Write a Short description. One line, shown on the map card. For example, "
        "“Girls’ hostel with 400 rooms”.")
step(6, "Location — click the building on the map to drop the pin. You never type "
        "coordinates. Zoom in as far as the map allows and place the pin on the "
        "entrance, not the centre of the roof: visitors are walked to the pin, and a pin "
        "in the middle of a large block sends them to the wrong side of it.")
step(7, "Narration — three tabs: English, हिन्दी and संस्कृतम्. Whatever you write here "
        "is what the app reads aloud to visitors.")
step(8, "Use Preview audio to hear it before saving. Write for the ear rather than the "
        "eye: short sentences, no abbreviations, no brackets. A tab that already has "
        "text is marked with a small dot, so you can see at a glance what is missing.")
step(9, "Photos — drag photographs onto the upload area, or click it to browse. The "
        "first photo becomes the cover shown on the map card; drag them into a different "
        "order to change which one that is.")
step(10, "A 360° panorama can be added for the virtual tour. It must be a single wide "
         "equirectangular image, and it must be saved as a JPEG — other formats upload "
         "but cannot be displayed.")
step(11, "Details — all optional, and worth filling in as you gather them: Number of "
         "floors, Capacity, Opens at, Closes at, Contact and a Video link.")
step(12, "Tick Wheelchair accessible only where a step-free route genuinely exists. The "
         "app uses this to route wheelchair users, so a hopeful tick sends someone to a "
         "flight of stairs.")
step(13, "Visibility — Visible to visitors controls whether the building appears in the "
         "app at all. Leave it switched off while you are still gathering photographs, "
         "then switch it on when the entry is ready.")
step(14, "Save. Open the app on a phone: the new building is already there.")

h2("Editing, hiding and deleting")

bullet("To edit — open Buildings, find the row and choose Edit. The same form opens "
       "with everything filled in. Save, and phones update within the minute.")
bullet("To hide temporarily — edit it and switch off Visible to visitors. The entry, "
       "its photographs and its narration are all kept; it simply stops appearing in "
       "the app. This is the right choice for a building under renovation.")
bullet("To remove permanently — delete it. Prefer hiding. A deleted building takes its "
       "photographs and all three narration scripts with it, and any QR signboard "
       "already printed for it stops working.")

# ------------------------------------------------- 4. spots

h1(4, "Tourist spots and photo spots")

para(
    "These use the same form as buildings, with a few additions of their own.",
    size=10.5, after=6,
)

bullet("Tourist spots — temples, heritage sites, gardens, and anything a visitor comes "
       "to see rather than to enter for business. They have their own tab in the app, "
       "and extra fields for best visiting time, dress code and whether photography is "
       "allowed.")
bullet("Photo spots — simply good places to take a photograph. A name, a location and a "
       "line of description is all they need.")

callout(
    "Where photography is not permitted, record it in the tourist spot’s settings. The "
    "app then shows a clear “No photos” badge before the visitor arrives, which does "
    "more to protect a shrine than a sign at the door read after the picture is taken."
)

# ------------------------------------------------- 5. paths

h1(5, "Tracing a campus footpath")

para(
    "This is the part of DSVV GPS that no public map can do for the university. "
    "Ordinary map data contains the roads around the campus but almost none of the "
    "walkways inside it, which is why general navigation apps send visitors the long "
    "way round. Every path traced here makes the app’s directions shorter and more "
    "accurate.",
    size=10.5, after=8,
)

h2("Method A — draw it on satellite imagery")

step(1, "Go to Campus paths and choose Draw a path. The map switches to satellite "
        "imagery so the actual walkways are visible.")
step(2, "Click along the path, one point at a time. A straight stretch needs only two "
        "points, one at each end; add points where the path bends. Undo point removes "
        "the last one if you misclick.")
step(3, "Tick Step-free — usable by a wheelchair if the whole stretch has no steps, and "
        "Lit after dark if it has working lights.")
step(4, "Choose Save path. The button shows how many points you have placed.")

callout(
    "Make paths meet. The app joins two paths into a junction when their ends are within "
    "about six metres of each other. A path that does not connect to the existing "
    "network will never be used for directions — so always start a new path on, or very "
    "near, the end of one already drawn."
)

h2("Method B — record it by walking")

para(
    "Where trees or a roof hide the path from satellite view, walk it instead. This is "
    "more accurate than tracing, and it is the better method for narrow or covered "
    "walkways.",
    size=10.5, after=6,
)

step(1, "On the dashboard, open Campus paths and choose Map a path on foot. A QR code "
        "appears on the screen.")
step(2, "Scan that code with the DSVV GPS app on a phone. The path recorder opens.")
step(3, "Walk the path at a normal pace with the phone in hand, staying on the walkway. "
        "Stop the recording at the end.")
step(4, "Back on the dashboard, the walk appears under Walked recordings. Review it and "
        "save it into the network.")

# ------------------------------------------------- 6. QR

h1(6, "Printing QR signboards")

step(1, "Open QR Centre and choose what to print: Buildings and spots, Buildings only, "
        "Tourist spots only, or the Main gate check-in code.")
step(2, "Print. Each code comes on a card with the place name already set, ready to be "
        "mounted.")
step(3, "Mount them at eye level, out of direct rain, near the entrance of the place "
        "they name.")

callout(
    "The main gate code matters most. It is how a visitor who has never heard of the app "
    "discovers it, and it is what counts arrivals on campus. Nothing personal is "
    "recorded — no name, no account, no device identifier — only that someone arrived, "
    "and when."
)

para(
    "Reprint a code only if the web address changed. Renaming a building does not "
    "invalidate its sign; changing its Web address (slug) does. Print a fresh card "
    "whenever that field is edited.",
    size=10.5, after=6,
)

# ------------------------------------------------- 7. analytics

h1(7, "Reading the analytics")

bullet("Visitors today — gate check-ins. Useful before an event, and for reporting "
       "arrivals across a convocation week.")
bullet("Most-viewed buildings — what visitors actually look up. The buildings at the top "
       "of this list are the ones worth photographing well and giving a full narration "
       "in all three languages.")
bullet("Peak hours — when people arrive, in Indian Standard Time. Useful for staffing "
       "the reception desk.")

para(
    "All of it is anonymous by design. The app never asks a visitor to create an "
    "account, and there is nothing in these figures that could identify an individual.",
    size=10.5, before=4, after=6,
)

# ------------------------------------------------- 8. developer

h1(8, "When you need a developer")

para(
    "A short list, and deliberately so. If a task is not on it, it can almost certainly "
    "be done from the dashboard without help.",
    size=10.5, after=8,
)

make_table(
    ["Situation", "Kind of change"],
    [
        ["A staff member needs a dashboard login, or one must be removed", "Developer"],
        ["Something in the app looks wrong, or a screen behaves oddly", "App improvement"],
        ["A new feature, or a change to how a screen works", "App improvement"],
        ["The app icon, name or permissions should change", "New app version"],
        ["Google requires the yearly Android update — usually around August",
         "New app version"],
    ],
    widths=[11.6, 5.0],
)

callout(
    "The yearly Android update is the only scheduled maintenance this app has. Google "
    "raises the minimum Android version that apps must be built against once a year. "
    "Missing it does not break the app already installed on phones, but it stops new "
    "visitors downloading it from the Play Store. Budget roughly one day of developer "
    "time each year, and put it in the diary."
)

# ------------------------------------------------- 9. accounts

h1(9, "Accounts that must stay alive")

para(
    "DSVV GPS runs on five services. If any one of them lapses, part of the app stops "
    "working. Keep this page with whoever renews university subscriptions.",
    size=10.5, after=8,
)

make_table(
    ["Service", "What it holds", "If it lapses"],
    [
        ["Supabase", "All campus data, photographs and narration scripts",
         "The app shows only what each phone has already saved"],
        ["Mapbox", "The map itself", "Maps stop drawing"],
        ["Vercel", "The admin dashboard", "Nothing new can be added"],
        ["Expo", "App builds and wireless updates",
         "No further app updates can be sent"],
        ["Google Play", "The public listing",
         "New visitors cannot download the app"],
    ],
    widths=[3.2, 7.2, 6.2],
)

callout(
    "Register every one of these to a university address, not a personal one. A "
    "departmental mailbox that outlives any individual staff member or student is what "
    "makes the app survivable in the long term. An account tied to a graduate’s personal "
    "email is the most common way a working university app is lost."
)

# ------------------------------------------------- 10. troubleshooting

h1(10, "If something looks wrong")

PROBLEMS = [
    ("A building I added is not showing in the app",
     "Check that Visible to visitors is switched on in that building’s form — this is "
     "the cause almost every time. If it is already on, close the app fully on the "
     "phone (swipe it out of the recent apps list, not just press Home) and open it "
     "again."),
    ("The app sends visitors the long way round",
     "There is no traced footpath between those two places, so the app has fallen back "
     "to the roads. Open Campus paths and trace the missing walkway. If a path is "
     "already drawn there, check that its ends actually meet the neighbouring paths — "
     "paths stopping a few metres short of each other are not treated as connected."),
    ("The audio guide is silent in Hindi or Sanskrit",
     "The narration for that language is empty. Open the building, go to Narration, and "
     "check whether the tab has a dot beside it; no dot means no text. If the text is "
     "there and the phone still says nothing, that phone has no voice installed for the "
     "language — Android ships Hindi widely and Sanskrit rarely, and will fall back to "
     "another accent rather than stay silent."),
    ("A 360° panorama shows a black screen",
     "The image is not a JPEG. Re-save it as a JPEG and upload it again. Other formats "
     "upload successfully but cannot be displayed by the phone’s graphics system."),
    ("A photograph will not upload",
     "Check that you are still signed in — sessions expire. Reload the page, sign in "
     "again and retry."),
    ("The map area is blank or grey",
     "This is the Mapbox account rather than your data. Contact the developer."),
]

for problem, answer in PROBLEMS:
    para(problem, size=10.5, bold=True, colour=INDIGO, before=8, after=2)
    para(answer, size=10.5, after=4)

# ------------------------------------------------- record sheet

document.add_page_break()

h1(11, "Record sheet")

para(
    "Complete this page and store it with the office records. It is what allows the app "
    "to be handed on to whoever holds this role next.",
    size=10.5, after=10,
)

make_table(
    ["What", "Write it here"],
    [
        ["Dashboard address", ""],
        ["Office login email", ""],
        ["Who holds the password", ""],
        ["Developer name and contact", ""],
        ["Supabase account owner", ""],
        ["Mapbox account owner", ""],
        ["Vercel account owner", ""],
        ["Expo account owner", ""],
        ["Google Play account owner", ""],
        ["Date of last yearly Android update", ""],
    ],
    widths=[6.6, 10.0],
)

para(
    "DSVV GPS · Dev Sanskriti Vishwavidyalaya, Haridwar",
    size=9.5, colour=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER, before=18, after=0,
)

document.save("DSVV-GPS-Campus-Office-Handbook.docx")
print("Written DSVV-GPS-Campus-Office-Handbook.docx")

"""Draw the architecture diagrams in docs/architecture/.

    python docs/architecture/generate.py

Writes index.html (every diagram with its explanation, light and dark) and one
.svg per diagram for the README. Edit the figures below and rerun when the
architecture changes: a new route, table, scheduled job or step in the release
flow. Nothing outside the standard library is needed.

Style: the diagram-design plugin's rules (orthogonal connectors, masked labels,
4px grid, 1-2 accent elements per figure) in the app's own colours.
"""
import math, re
from pathlib import Path

OUT = Path(__file__).parent

# ---- skin (light values live in attributes; dark is remapped by CSS attribute selectors) ----
PAPER, PAPER2, INK, MUTED, SOFT, ACCENT, LINK, WHITE = (
    "#f6f7f9", "#eceef2", "#15171c", "#4b5162", "#5c6272", "#4a7a0c", "#2e5aa8", "#ffffff")
DARK = {PAPER: "#0b0c0f", PAPER2: "#16181d", INK: "#f3f4f6", MUTED: "#a3a8b3", SOFT: "#8b909c",
        ACCENT: "#b6ff2e", LINK: "#7aa7ef", WHITE: "#14161b"}
RGB_DARK = {(21, 23, 28): (243, 244, 246), (75, 81, 98): (163, 168, 179), (74, 122, 12): (182, 255, 46)}

def ink(a): return f"rgba(21,23,28,{a})"
def mut(a): return f"rgba(75,81,98,{a})"
def acc(a): return f"rgba(74,122,12,{a})"

SANS = "'Inter', system-ui, sans-serif"
MONO = "'Geist Mono', ui-monospace, monospace"

def r4(v): return int(math.ceil(v / 4.0) * 4)
def esc(s): return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

KINDS = {
    "backend": (WHITE, INK, ""),
    "focal": (acc(0.08), ACCENT, ""),
    "store": (ink(0.05), MUTED, ""),
    "input": (mut(0.10), SOFT, ""),
    "optional": (ink(0.02), ink(0.20), ' stroke-dasharray="4,3"'),
}

def node(x, y, w, h, name, subs=(), tag=None, kind="backend", anchor="middle", name_y=None):
    fill, stroke, dash = KINDS[kind]
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{PAPER}"/>',
         f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1"{dash}/>']
    if tag:
        tw = r4(len(tag) * 7 * 0.62 + len(tag) * 0.56 + 8)
        tcol = MUTED if kind != "focal" else ACCENT
        o.append(f'<rect x="{x+8}" y="{y+6}" width="{tw}" height="12" rx="2" fill="none" stroke="{tcol}" stroke-width="0.8" stroke-opacity="0.5"/>')
        o.append(f'<text x="{x+8+tw/2:g}" y="{y+15}" fill="{tcol}" font-size="7" font-family="{MONO}" text-anchor="middle" letter-spacing="0.08em">{esc(tag)}</text>')
    cx = x + w / 2
    block = 14 + 14 * len(subs)
    ny = name_y if name_y is not None else y + h / 2 - block / 2 + 12 + (4 if tag and h <= 64 else 0)
    o.append(f'<text x="{cx:g}" y="{ny:g}" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}" text-anchor="{anchor}">{esc(name)}</text>')
    for i, s in enumerate(subs):
        o.append(f'<text x="{cx:g}" y="{ny + 15 + 13*i:g}" fill="{MUTED}" font-size="9" font-family="{MONO}" text-anchor="{anchor}">{esc(s)}</text>')
    return "\n".join(o)

def mask_w(text): return r4(len(text) * 8 * 0.62 + len(text) * 0.48 + 12)

def label(cx, top, text, color=SOFT):
    """Arrow label: mask rect with its top at `top` (12 tall), text centred."""
    w = mask_w(text)
    return (f'<rect x="{cx - w/2:g}" y="{top}" width="{w}" height="12" rx="2" fill="{PAPER}"/>'
            f'<text x="{cx:g}" y="{top+9}" fill="{color}" font-size="8" font-family="{MONO}" text-anchor="middle" letter-spacing="0.06em">{esc(text)}</text>')

def label_left(x, top, text, color=SOFT):
    """Label whose mask starts at x (beside a vertical segment)."""
    w = mask_w(text)
    return label(x + w / 2, top, text, color)

def label_right(x, top, text, color=SOFT):
    w = mask_w(text)
    return label(x - w / 2, top, text, color)

MARK = {"muted": MUTED, "ink": INK, "accent": ACCENT, "link": LINK}

def defs(prefix):
    m = "".join(
        f'<marker id="{prefix}-{k}" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">'
        f'<polygon points="0 0, 8 3, 0 6" fill="{c}"/></marker>' for k, c in MARK.items())
    return f"<defs>{m}</defs>"

def arrow(prefix, d, kind="muted", width=1.2, dash=None):
    c = MARK[kind]
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{width}"{da} marker-end="url(#{prefix}-{kind})"/>'

def zone(x, y, w, h, text):
    lw = r4(len(text) * 7 * 0.62 + len(text) * 0.98 + 12)
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{ink(0.02)}" stroke="{ink(0.10)}" stroke-width="0.8"/>'
            f'<rect x="{x+12}" y="{y+4}" width="{lw}" height="12" rx="2" fill="{PAPER}"/>'
            f'<text x="{x+12+lw/2:g}" y="{y+13}" fill="{SOFT}" font-size="7" font-family="{MONO}" text-anchor="middle" letter-spacing="0.14em">{esc(text)}</text>')

def legend(y, w, items):
    """items: (kind, text) where kind is line colour key, 'dash', or ('dot', colour)."""
    o = [f'<line x1="40" y1="{y-8}" x2="{w-40}" y2="{y-8}" stroke="{ink(0.10)}" stroke-width="0.8"/>',
         f'<text x="40" y="{y+12}" fill="{MUTED}" font-size="8" font-family="{MONO}" letter-spacing="0.14em">LEGEND</text>']
    x = 124
    for kind, text in items:
        if kind == "dash":
            o.append(f'<line x1="{x}" y1="{y+9}" x2="{x+28}" y2="{y+9}" stroke="{MUTED}" stroke-width="1.2" stroke-dasharray="5,4"/>')
        elif isinstance(kind, tuple):
            o.append(f'<circle cx="{x+12}" cy="{y+9}" r="{kind[2]}" fill="{kind[1]}"/>')
        else:
            o.append(f'<line x1="{x}" y1="{y+9}" x2="{x+28}" y2="{y+9}" stroke="{MARK[kind]}" stroke-width="{1.6 if kind=="accent" else 1.8 if kind=="ink" else 1.2}"/>')
        o.append(f'<text x="{x+36}" y="{y+12}" fill="{MUTED}" font-size="8" font-family="{MONO}" letter-spacing="0.06em">{esc(text)}</text>')
        x += 36 + r4(len(text) * 8 * 0.62 + len(text) * 0.48) + 32
    return "\n".join(o)

def svg(slug, w, h, title, desc, body):
    return (f'<div class="diagram-container"><svg viewBox="0 0 {w} {h}" style="min-width:{w}px" xmlns="http://www.w3.org/2000/svg" role="img" '
            f'aria-labelledby="{slug}-title {slug}-desc">\n<title id="{slug}-title">{esc(title)}</title>\n'
            f'<desc id="{slug}-desc">{esc(desc)}</desc>\n{defs(slug)}\n'
            f'<rect width="100%" height="100%" fill="{PAPER}"/>\n{body}\n</svg></div>')

# ======================= 1. System =======================
def fig_system():
    p = "sys"
    b = [zone(40, 48, 240, 496, "YOUR DEVICES"), zone(360, 48, 320, 496, "VERCEL"), zone(760, 48, 320, 496, "SUPABASE")]
    # arrows first
    b.append(arrow(p, "M260,124 H798", "accent", 1.6))
    b.append(arrow(p, "M196,152 V212 Q196,220 204,220 H418"))
    b.append(arrow(p, "M420,316 H132 Q124,316 124,308 V154"))
    b.append(arrow(p, "M260,404 H418"))
    b.append(arrow(p, "M620,316 H798", "ink", 1.8))
    b.append(arrow(p, "M620,404 H798", "ink", 1.8))
    b.append(arrow(p, "M920,464 V434"))
    # labels
    b += [label(530, 104, "AS YOU · RLS", ACCENT), label(312, 200, "LOADS PAGES"), label(276, 296, "WEB PUSH"),
          label(340, 384, "POST + TOKEN"), label(710, 296, "SERVICE ROLE", INK), label(710, 384, "SERVICE ROLE", INK),
          label_left(928, 442, "ADDS BILLS")]
    # nodes
    b.append(node(60, 96, 200, 56, "App in your browser", ["phone PWA or desktop tab"], "PWA"))
    b.append(node(60, 376, 200, 56, "iOS Shortcut", ["Apple Pay tap or receipt"], "IOS", "input"))
    b.append(node(420, 192, 200, 56, "Next.js app", ["pages · session cookie"], "WEB"))
    b.append(node(420, 288, 200, 56, "Reminders", ["/api/reminders · 20:00"], "API"))
    b.append(node(420, 376, 200, 56, "Ingest", ["/api/ingest"], "API"))
    b.append(node(800, 96, 240, 336, "Postgres", ["Auth · PostgREST", "RLS on all 18 tables", "user_id = auth.uid()", "signup trigger seeds data"], "DB", "focal"))
    b.append(node(800, 464, 240, 56, "pg_cron", ["auto_log_bills() · 00:05"], "CRON", "store"))
    b.append(legend(580, 1120, [("accent", "SIGNED IN AS YOU: RLS APPLIES"), ("ink", "SERVICE ROLE KEY: SKIPS RLS"), ("muted", "OTHER TRAFFIC")]))
    return svg(p, 1120, 620, "Budget Tracker system",
               "The app reads and writes Supabase directly as the signed-in user under RLS; only the ingest and reminders routes on Vercel use the service role key, and pg_cron adds due bills inside Postgres.",
               "\n".join(b))

# ======================= 2. ER =======================
def entity(x, y, w, name, fields, focal=False):
    h = r4(32 + 14 * len(fields) + 8)
    fill, stroke = (acc(0.08), ACCENT) if focal else (WHITE, INK)
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{PAPER}"/>',
         f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1"/>',
         f'<text x="{x+12}" y="{y+20}" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}">{esc(name)}</text>',
         f'<line x1="{x}" y1="{y+30}" x2="{x+w}" y2="{y+30}" stroke="{stroke}" stroke-width="0.8" stroke-opacity="0.4"/>']
    for i, f in enumerate(fields):
        col = ACCENT if f.startswith("#") and focal else (INK if f.startswith(("#", "→")) else MUTED)
        o.append(f'<text x="{x+12}" y="{y+46+14*i}" fill="{col}" font-size="9" font-family="{MONO}">{esc(f)}</text>')
    return "\n".join(o), h

def card(x, y, text, anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{SOFT}" font-size="8" font-family="{MONO}" text-anchor="{anchor}" letter-spacing="0.06em">{esc(text)}</text>'

def line(d):
    return f'<path d="{d}" fill="none" stroke="{MUTED}" stroke-width="1"/>'

def fig_er():
    b = []
    # relationships first
    b += [line("M400,136 V240"),                                   # tags → categories
          line("M240,80 H320"),                                    # budgets → categories
          line("M600,80 H520"),                                    # merchant_rules → categories
          line("M640,136 V180 Q640,188 632,188 H468 Q460,188 460,196 V240"),  # merchant_rules → tags
          line("M240,264 H272 Q280,264 280,256 V120 Q280,112 288,112 H320"),  # transactions → categories
          line("M240,296 H320"),                                   # transactions → tags
          line("M600,288 H520"),                                   # recurring → tags
          line("M800,288 H880"),                                   # recurring → goals
          line("M400,420 V336"),                                   # inbox → tags
          line("M320,476 H148 Q140,476 140,468 V352")]             # inbox → transactions
    b += [card(406, 150, "1"), card(406, 232, "N"),
          card(248, 74, "N"), card(312, 74, "1", "end"),
          card(592, 74, "N", "end"), card(528, 74, "1"),
          card(646, 152, "N"), card(466, 232, "0..1"),
          card(248, 258, "N"), card(312, 106, "1", "end"),
          card(248, 290, "N"), card(312, 290, "1", "end"),
          card(592, 282, "N", "end"), card(528, 282, "1"),
          card(808, 282, "N"), card(872, 282, "0..1", "end"),
          card(406, 412, "N"), card(406, 352, "0..1"),
          card(312, 470, "0..1", "end"), card(146, 368, "0..1")]
    for x, y, name, fields, focal in [
        (40, 40, "budgets", ["# id", "→ category_id", "monthly_limit"], False),
        (320, 40, "categories", ["# id", "name", "color · icon", "position"], True),
        (600, 40, "merchant_rules", ["# id", "pattern", "→ category_id", "→ tag_id"], False),
        (40, 240, "transactions", ["# id", "date · amount", "→ category_id", "→ tag_id", "description"], False),
        (320, 240, "tags", ["# id", "→ category_id", "name", "role (meals)"], True),
        (600, 240, "recurring_sentinel", ["# id", "→ tag_id", "expected_amount", "due_day · auto_log", "→ goal_id"], False),
        (880, 240, "goals", ["# id", "name", "target_amount", "status"], False),
        (320, 420, "inbox_items", ["# id", "merchant · amount", "status", "→ suggested_tag_id", "→ transaction_id"], False),
    ]:
        b.append(entity(x, y, 200, name, fields, focal)[0])
    b.append(f'<text x="600" y="456" fill="{MUTED}" font-size="9" font-family="{MONO}">every table also has</text>')
    b.append(f'<text x="600" y="470" fill="{INK}" font-size="9" font-family="{MONO}">→ user_id  (auth.users)</text>')
    b.append(f'<text x="600" y="484" fill="{MUTED}" font-size="9" font-family="{MONO}">RLS: user_id = auth.uid()</text>')
    b.append(legend(576, 1120, [(("dot", INK, 0), "# PRIMARY KEY"), (("dot", INK, 0), "→ FOREIGN KEY"), (("dot", INK, 0), "1 · N · 0..1 = HOW MANY ON EACH END")]))
    return svg("er", 1120, 612, "Budget Tracker data model",
               "Categories and tags are the hub: transactions, budgets, merchant rules, recurring bills and inbox items all point at them, recurring bills can fund a goal, and every table belongs to one user.",
               "\n".join(b))

# ======================= 3. Sequence =======================
def fig_seq():
    p = "seq"
    xs = {"sc": 160, "in": 440, "db": 720, "ui": 1000}
    b = []
    for cx in xs.values():
        b.append(f'<line x1="{cx}" y1="88" x2="{cx}" y2="520" stroke="{ink(0.20)}" stroke-width="1" stroke-dasharray="3,3"/>')
    # opt fragment
    b.append(f'<rect x="412" y="280" width="336" height="80" rx="4" fill="{ink(0.02)}" stroke="{ink(0.22)}" stroke-width="1"/>')
    b.append(f'<rect x="412" y="280" width="40" height="16" rx="2" fill="{PAPER}" stroke="{ink(0.22)}" stroke-width="1"/>')
    b.append(f'<text x="432" y="292" fill="{MUTED}" font-size="8" font-family="{MONO}" text-anchor="middle" letter-spacing="0.12em">OPT</text>')
    b.append(f'<text x="460" y="292" fill="{MUTED}" font-size="8" font-family="{MONO}" letter-spacing="0.04em">[not the same receipt, not a repeat within 10 min]</text>')
    # time break
    b.append(f'<line x1="40" y1="420" x2="1080" y2="420" stroke="{ink(0.12)}" stroke-width="1" stroke-dasharray="2,4"/>')
    b.append(label(580, 414, "LATER · IN APP", MUTED))
    # activation bar
    b.append(f'<rect x="436" y="128" width="8" height="264" fill="{ink(0.06)}" stroke="{MUTED}" stroke-width="0.8"/>')
    # messages
    b.append(arrow(p, "M160,136 H434"));                         b.append(label(298, 118, "POST TEXT+TOKEN"))
    b.append(arrow(p, "M444,176 H718", "ink", 1.8));                  b.append(label(580, 158, "LOOKUP SHA256", INK))
    b.append(arrow(p, "M720,208 H446", "muted", 1, "5,4"));      b.append(label(580, 190, "OWNER USER_ID"))
    b.append(arrow(p, "M444,236 H484 Q492,236 492,244 V252 Q492,260 484,260 H446"))
    b.append(label_left(500, 242, "PARSE · RULES"))
    b.append(arrow(p, "M444,336 H718", "ink", 1.8));                  b.append(label(580, 318, "INSERT INBOX", INK))
    b.append(arrow(p, "M436,384 H162", "muted", 1, "5,4"));      b.append(label(298, 366, "RM 10 · SHOP"))
    b.append(arrow(p, "M1000,456 H722", "accent", 1.6));         b.append(label(860, 438, "INSERT EXPENSE", ACCENT))
    b.append(arrow(p, "M1000,496 H722"));                        b.append(label(860, 478, "MARK ACCEPTED"))
    # actors
    b.append(node(60, 40, 200, 48, "iOS Shortcut", [], "IOS", "input"))
    b.append(node(340, 40, 200, 48, "Ingest", ["/api/ingest"], "API"))
    b.append(node(620, 40, 200, 48, "Postgres", ["api_tokens · inbox_items"], "DB", "focal"))
    b.append(node(900, 40, 200, 48, "Inbox page", ["signed in as you"], "WEB"))
    b.append(legend(552, 1120, [("ink", "SERVICE ROLE"), ("accent", "AS YOU, UNDER RLS"), ("dash", "REPLY")]))
    return svg(p, 1120, 588, "Capturing a payment",
               "The Shortcut posts receipt text with a personal token; the ingest route finds the token's owner, parses the payment and files it in that person's Inbox; the expense is only created later, when the user accepts it in the app.",
               "\n".join(b))

# ======================= 4. Timeline =======================
def fig_time():
    b = []
    x0, x1, y = 80, 1040, 180
    b.append(f'<line x1="{x0}" y1="{y}" x2="{x1}" y2="{y}" stroke="{MUTED}" stroke-width="1"/>')
    for h in range(0, 25, 3):
        x = x0 + 40 * h
        b.append(f'<line x1="{x}" y1="{y-4}" x2="{x}" y2="{y+4}" stroke="{MUTED}" stroke-width="1"/>')
        b.append(f'<text x="{x}" y="{y+20}" fill="{SOFT}" font-size="8" font-family="{MONO}" text-anchor="middle" letter-spacing="0.06em">{h:02d}:00</text>')
    def ev(hours, above, name, subs, focal=False, anchor="start"):
        x = x0 + 40 * hours
        out = []
        top, bot = (96 + 14 * (2 - len(subs)), y) if above else (y, 268)
        out.append(f'<line x1="{x:g}" y1="{y - 8 if above else y + 28}" x2="{x:g}" y2="{(132 if above else 244)}" stroke="{ink(0.30)}" stroke-width="1"/>')
        out.append(f'<circle cx="{x:g}" cy="{y}" r="{6 if focal else 4}" fill="{ACCENT if focal else INK}"/>')
        ny = 84 if above else 262
        tx = x if anchor != "start" else x - 4
        out.append(f'<text x="{tx:g}" y="{ny}" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}" text-anchor="{anchor}">{esc(name)}</text>')
        for i, s in enumerate(subs):
            out.append(f'<text x="{tx:g}" y="{ny + 15 + 13*i}" fill="{MUTED}" font-size="9" font-family="{MONO}" text-anchor="{anchor}">{esc(s)}</text>')
        return "\n".join(out)
    b.append(ev(5 / 60, True, "00:05  Bills auto-add", ["pg_cron → auto_log_bills()", "inserts bills due today"], True))
    b.append(ev(2, False, "Sun 02:00  Weekly backup", ["GitHub Actions · Sundays only", "pg_dump → age → artifact 90d"]))
    b.append(ev(20, True, "20:00  Reminders", ["Vercel Cron → /api/reminders", "Web Push + icon badge"], False, "middle"))
    b.append(f'<text x="{x1}" y="{y+40}" fill="{SOFT}" font-size="8" font-family="{MONO}" text-anchor="end" letter-spacing="0.14em">MALAYSIA TIME · UTC+8</text>')
    b.append(legend(332, 1120, [(("dot", ACCENT, 5), "WRITES YOUR EXPENSES"), (("dot", INK, 4), "OTHER JOB")]))
    return svg("time", 1120, 368, "What runs on its own",
               "Three scheduled jobs in Malaysia time: bills are added at 00:05 every night by pg_cron, the database is backed up every Sunday at 02:00 by GitHub Actions, and reminders are pushed at 20:00 every day by Vercel Cron.",
               "\n".join(b))

# ======================= 5. Setup flowchart =======================
def oval(x, y, w, h, name, sub=None):
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h//2}" fill="{PAPER}"/>',
         f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h//2}" fill="{ink(0.05)}" stroke="{INK}" stroke-width="1"/>']
    cy = y + h / 2 + (4 if not sub else -2)
    o.append(f'<text x="{x+w/2:g}" y="{cy:g}" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}" text-anchor="middle">{esc(name)}</text>')
    if sub:
        o.append(f'<text x="{x+w/2:g}" y="{cy+14:g}" fill="{MUTED}" font-size="9" font-family="{MONO}" text-anchor="middle">{esc(sub)}</text>')
    return "\n".join(o)

def fig_setup():
    p = "setup"
    b = []
    b.append(arrow(p, "M280,80 V110"))
    b.append(arrow(p, "M380,160 H672 Q680,160 680,168 V238", "accent", 1.6)); b.append(label(526, 140, "YES", ACCENT))
    b.append(arrow(p, "M280,208 V238"));  b.append(label_left(288, 214, "NO · how production began"))
    b.append(arrow(p, "M280,296 V334"))
    b.append(arrow(p, "M280,392 V430"))
    b.append(arrow(p, "M280,488 V534"))
    b.append(arrow(p, "M680,296 V552 Q680,560 672,560 H402"))
    b.append(oval(160, 40, 240, 40, "Set up the database"))
    b.append(f'<polygon points="280,112 380,160 280,208 180,160" fill="{PAPER}"/>')
    b.append(f'<polygon points="280,112 380,160 280,208 180,160" fill="{WHITE}" stroke="{INK}" stroke-width="1"/>')
    b.append(f'<text x="280" y="158" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}" text-anchor="middle">New, empty</text>')
    b.append(f'<text x="280" y="172" fill="{INK}" font-size="12" font-weight="600" font-family="{SANS}" text-anchor="middle">project?</text>')
    b.append(node(580, 240, 200, 56, "Run schema.sql", ["one run · refuses a set-up DB"], None, "focal"))
    b.append(node(180, 240, 200, 56, "First tables", ["legacy/initial_tables.sql"]))
    b.append(node(180, 336, 200, 56, "Lock it down", ["legacy/secure_rls.sql"]))
    b.append(node(180, 432, 200, 56, "Every migration", ["scripts/migrations · in order"]))
    b.append(oval(160, 536, 240, 48, "Same database", "schema.test.ts compares"))
    return svg(p, 960, 624, "Two ways to build the database",
               "A new project runs schema.sql once. The production database was built the original way: the first tables, secure_rls.sql, then every migration. A test builds both and checks they end up identical.",
               "\n".join(b))

# ======================= 6. Shipping =======================
def fig_ship():
    p = "ship"
    b = [zone(240, 40, 280, 320, "ON EVERY PUSH"), zone(760, 40, 240, 320, "AFTER MERGE")]
    b.append(arrow(p, "M200,182 H212 Q220,182 220,174 V116 Q220,108 228,108 H278"))
    b.append(arrow(p, "M200,196 H278"))
    b.append(arrow(p, "M200,210 H212 Q220,210 220,218 V276 Q220,284 228,284 H278"))
    b.append(arrow(p, "M480,108 H532 Q540,108 540,116 V174 Q540,182 548,182 H558"))
    b.append(arrow(p, "M480,196 H558"))
    b.append(arrow(p, "M480,284 H532 Q540,284 540,276 V218 Q540,210 548,210 H558"))
    b.append(arrow(p, "M640,168 V116 Q640,108 648,108 H798", "accent", 1.6)); b.append(label(724, 88, "MERGE", ACCENT))
    b.append(arrow(p, "M880,136 V166", "muted", 1, "5,4")); b.append(label_left(888, 145, "IF ANY"))
    b.append(arrow(p, "M880,224 V254"));  b.append(label_left(888, 233, "RELEASE"))
    b.append(node(40, 168, 160, 56, "Push a branch", ["feat/<topic> · fix/…"], None, "input"))
    b.append(node(280, 80, 200, 56, "CI · checks", ["types · lint · tests · build"], "CI"))
    b.append(node(280, 168, 200, 56, "CI · backup round trip", ["dump → restore, Postgres 17"], "CI"))
    b.append(node(280, 256, 200, 56, "Vercel preview", ["same Supabase as prod"], "WEB"))
    b.append(node(560, 168, 160, 56, "PR into main", ["ruleset: PR required"], "PR", "focal"))
    b.append(node(800, 80, 160, 56, "Production", ["Vercel deploys main"], "WEB"))
    b.append(node(800, 168, 160, 56, "Run the migration", ["SQL Editor, by hand"], None, "optional"))
    b.append(node(800, 256, 160, 56, "Tag vX.Y.Z", ["annotated tag"], None, "store"))
    b.append(legend(392, 1040, [("accent", "THE ONE WAY INTO MAIN"), ("dash", "ONLY IF THE PR HAS A MIGRATION")]))
    return svg(p, 1040, 428, "Shipping a change",
               "A push to a change branch runs two CI jobs and a Vercel preview; once all pass, the pull request is merged into main, Vercel deploys production, any migration is run by hand, and the release is tagged.",
               "\n".join(b))

# ======================= 7. Release lifecycle =======================
def fig_release():
    p = "rel"
    X = [52, 228, 404, 580, 756, 932]
    b = [zone(36, 56, 520, 272, "ON THE CHANGE BRANCH"), zone(740, 56, 168, 272, "ON MAIN")]
    for i in range(5):
        kind, width = ("accent", 1.6) if i == 3 else ("muted", 1.2)
        b.append(arrow(p, f"M{X[i]+136},124 H{X[i+1]-2}", kind, width))
    b.append(arrow(p, "M472,152 V254", "muted", 1.2, "5,4")); b.append(label_left(480, 196, "FOLDED"))
    b.append(arrow(p, "M824,152 V254")); b.append(label_left(832, 196, "NORMAL"))
    b.append(arrow(p, "M1000,152 V254", "muted", 1.2, "5,4")); b.append(label_left(1008, 196, "IF BROKEN"))
    b.append(node(X[0], 96, 136, 56, "Develop", ["npm run dev"], None, "input"))
    b.append(node(X[1], 96, 136, 56, "Run the checks", ["type-check · lint", "test · build"]))
    b.append(node(X[2], 96, 136, 56, "Bump version", ["package.json", "changelog.md"]))
    b.append(node(X[3], 96, 136, 56, "PR into main", ["CI + Vercel preview"], "PR", "focal"))
    b.append(node(X[4], 96, 136, 56, "Production", ["Vercel deploys main"], "WEB"))
    b.append(node(X[5], 96, 136, 56, "Smoke test", ["desktop · phone PWA"]))
    b.append(node(X[2], 256, 136, 56, "Tag release commit", ["git tag -a vX.Y.Z"], None, "store"))
    b.append(node(X[4], 256, 136, 56, "Tag merge commit", ["git tag -a vX.Y.Z"], None, "store"))
    b.append(node(X[5], 256, 136, 56, "Instant rollback", ["Vercel deployments"], None, "optional"))
    b.append(legend(372, 1120, [("accent", "MERGE: THE ONE WAY INTO MAIN"), ("dash", "ONLY SOMETIMES")]))
    return svg(p, 1120, 412, "Releasing a version",
               "Develop, run the checks and bump the version on the change branch, open a pull request into main, merge it so Vercel deploys production, then smoke test. The tag goes on the merge commit, or on the release commit when several versions go out in one PR. If production is broken, Vercel rolls back to the previous deployment.",
               "\n".join(b))

# ======================= page =======================
FIGS = [
    ("The system", "Pages come from Vercel, but your data doesn't pass through it. The app in your browser reads and writes Supabase itself, signed in as you, so Row-Level Security decides every row it sees. Vercel runs server code only for the two jobs that have no signed-in user.",
     fig_system, "The middleware on Vercel only refreshes the session cookie and sends signed-out visitors to <code>/login</code>; it isn't what keeps other people out, RLS is. <b>Try the demo</b> skips Supabase and runs on made-up data in memory."),
    ("Data model", "Everything hangs off categories and tags. The RLS policies check both ends: the row is yours, and so is whatever it points at.",
     fig_er, "Not drawn: <code>goal_contributions</code> → goals, <code>savings_balances</code> → <code>savings_accounts</code>, and the tables that only point at their owner (<code>user_profiles</code>, <code>api_tokens</code>, <code>push_subscriptions</code>, <code>reminder_settings</code>, <code>reminder_log</code>, <code>job_runs</code>, the old <code>monthly_savings</code>). A trigger on <code>auth.users</code> gives each new account a profile, ten categories and five meal tags."),
    ("Capturing a payment", "A Shortcut can't sign in, so it sends a personal token. The server swaps the token for its owner and files the payment in that person's Inbox. Nothing reaches your expenses until you accept it in the app, as yourself.",
     fig_seq, "Tokens are stored only as SHA-256 hashes, and an account can hold at most 500 waiting items. The reply is the line the Shortcut shows as its notification."),
    ("What runs on its own", "Three schedules on three systems. Each run is recorded in <code>job_runs</code>, so Settings shows the last one and Overview warns you when a run fails or doesn't happen.",
     fig_time, "The bill run can safely repeat: an ongoing bill is skipped once anything with its tag is logged that month, an instalment plan only adds what's still short, and an advisory lock stops a manual run and the scheduled one from both inserting. The backup is encrypted with your age key before upload, because the repository is public."),
    ("Two ways to build the database", "A new project runs one file. Production was built the original way, from the first tables through every migration in order; a test checks both match.",
     fig_setup, "Adding a migration means changing both paths: a new file in <code>scripts/migrations/</code>, listed in the README, and the same change in <code>schema.sql</code>. The test compares columns, constraints, policies, grants, triggers and the cron job, and fails until they match. It caught v0.29.0's missing <code>reminder_settings.inbox</code> column."),
    ("Shipping a change", "One branch per change, one pull request into <code>main</code>. There's no staging server, so CI and the PR's Vercel preview are the checks before production.",
     fig_ship, "CI runs on every push and on PRs into <code>main</code>. Each change has its own branch, deleted after the merge. The <code>protect-main</code> ruleset blocks direct pushes, force-pushes and deleting the branch. A version bump can be folded into the next PR by tagging its release commit on the branch, as v0.29.0 was."),
    ("Releasing a version", "A release is a normal change plus a version bump and a tag. The tag says which code a version is; it doesn't deploy anything, merging into <code>main</code> does.",
     fig_release, "Steps are in <code>docs/version-bump.md</code>: bump with <code>npm version --no-git-tag-version</code>, add the changelog section, commit as <code>chore(release): bump version to vX.Y.Z</code>. Tag the merge commit on <code>main</code>, or, to fold several versions into one PR, tag each release commit on the change branch before merging. If the smoke test fails, roll back in Vercel first, then fix forward."),
]

ACCESS = """
<section>
  <h2>Who can reach the data</h2>
  <p>Three ways into the database, each with its own key. The app depends on keeping the second and third away from the browser.</p>
  <div class="cards">
    <div class="card"><p class="eyebrow">Browser</p><h3><span class="dot acc"></span>The app, as you</h3><p>Public anon key plus your session JWT. Every query goes through RLS: you see rows where <code>user_id = auth.uid()</code>, and a new row may only point at your own categories, tags, goals and accounts.</p></div>
    <div class="card"><p class="eyebrow">Vercel only</p><h3><span class="dot ink"></span>Server routes</h3><p><code>SUPABASE_SERVICE_ROLE_KEY</code>. <code>/api/ingest</code> trusts a hashed personal token instead of a session; <code>/api/reminders</code> needs <code>CRON_SECRET</code> and reads every account.</p></div>
    <div class="card"><p class="eyebrow">GitHub Secrets</p><h3><span class="dot ink"></span>Weekly backup</h3><p><code>SUPABASE_DB_URL</code>, never passed to forks. The dump is encrypted before it's uploaded.</p></div>
  </div>
</section>"""

def page():
    sections = []
    for i, (h, lede, fn, cap) in enumerate(FIGS):
        sections.append(f"<section>\n  <h2>{h}</h2>\n  <p>{lede}</p>\n  <figure>\n{fn()}\n  <figcaption>{cap}</figcaption>\n  </figure>\n</section>")
        if i == 0:
            sections.append(ACCESS)
    body = "\n".join(sections)
    # dark-mode remap of every colour used in an attribute
    used = set(re.findall(r'(?:fill|stroke)="([^"]+)"', body))
    rules = []
    for c in sorted(used):
        d = DARK.get(c)
        m = re.fullmatch(r"rgba\((\d+),(\d+),(\d+),([\d.]+)\)", c)
        if m:
            base = tuple(int(v) for v in m.groups()[:3])
            if base in RGB_DARK:
                r, g, bl = RGB_DARK[base]
                d = f"rgba({r},{g},{bl},{m.group(4)})"
        if d:
            for prop in ("fill", "stroke"):
                rules.append(f'svg [{prop}="{c}"]{{{prop}:{d}}}')
    dark_css = "\n".join(rules)
    head = f"""<title>Budget Tracker Architecture</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<style>
*, *::before, *::after {{ box-sizing: border-box; }}
:root {{ --paper:{PAPER}; --ink:{INK}; --muted:{MUTED}; --soft:{SOFT}; --accent:{ACCENT}; --card:{WHITE}; --rule:{ink(0.12)}; --code:{ink(0.05)};
  --sans:{SANS}; --serif:'Instrument Serif', Georgia, serif; --mono:{MONO}; }}
@media (prefers-color-scheme: dark) {{
  :root {{ --paper:{DARK[PAPER]}; --ink:{DARK[INK]}; --muted:{DARK[MUTED]}; --soft:{DARK[SOFT]}; --accent:{DARK[ACCENT]}; --card:{DARK[WHITE]}; --rule:rgba(243,244,246,0.12); --code:rgba(243,244,246,0.06); color-scheme: dark; }}
{dark_css}
}}
html, body {{ margin: 0; background: var(--paper); color: var(--ink); }}
body {{ font-family: var(--sans); font-size: 15px; line-height: 1.6; }}
.frame {{ max-width: 1200px; margin: 0 auto; padding: 48px max(16px, env(safe-area-inset-right, 0px)) 80px max(16px, env(safe-area-inset-left, 0px)); display: grid; gap: 64px; }}
.eyebrow {{ font-family: var(--mono); font-size: 0.66rem; font-weight: 500; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); margin: 0; }}
h1 {{ font-family: var(--serif); font-weight: 400; font-size: clamp(2rem, 3vw + 1rem, 2.75rem); letter-spacing: -0.02em; line-height: 1.1; margin: 0; }}
h2 {{ font-family: var(--serif); font-weight: 400; font-size: 1.75rem; letter-spacing: -0.01em; line-height: 1.15; margin: 0; }}
header, section {{ display: grid; gap: 14px; min-width: 0; }}
p {{ margin: 0; max-width: 70ch; }}
.lede {{ font-size: 17px; color: var(--muted); }}
figure {{ margin: 8px 0 0; display: grid; gap: 12px; min-width: 0; }}
.diagram-container {{ width: 100%; overflow-x: auto; }}
.diagram-container svg {{ width: 100%; height: auto; display: block; }}
figcaption {{ font-size: 14px; color: var(--muted); max-width: 76ch; }}
figcaption b {{ color: var(--ink); font-weight: 600; }}
code {{ font-family: var(--mono); font-size: .86em; background: var(--code); padding: 1px 5px; border-radius: 4px; }}
.stack {{ display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 4px 0 0; list-style: none; }}
.stack li {{ font-family: var(--mono); font-size: 12px; padding: 3px 10px; border: 1px solid var(--rule); border-radius: 4px; color: var(--muted); background: var(--card); }}
.stack li b {{ color: var(--ink); font-weight: 600; }}
.cards {{ display: grid; grid-template-columns: 1.1fr 1fr 0.9fr; gap: 12px; }}
@media (max-width: 760px) {{ .cards {{ grid-template-columns: 1fr; }} }}
.card {{ background: var(--card); border: 1px solid var(--rule); border-radius: 6px; padding: 1.25rem; display: grid; gap: 8px; align-content: start; min-width: 0; }}
.card h3 {{ margin: 0; font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }}
.card p:not(.eyebrow) {{ font-size: 14px; color: var(--muted); }}
.dot {{ width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--ink); }}
.dot.acc {{ background: var(--accent); }}
footer {{ font-family: var(--mono); font-size: 11px; color: var(--muted); border-top: 1px solid var(--rule); padding-top: 16px; }}
@media print {{ .diagram-container {{ overflow-x: visible; }} .diagram-container svg {{ min-width: 0 !important; }} }}
</style>"""
    main = f"""<div class="frame">
<header>
  <p class="eyebrow">budget-tracker · v0.29.0 · architecture</p>
  <h1>Budget Tracker Architecture</h1>
  <p class="lede">A Next.js app on Vercel in front of one Supabase Postgres database. The browser talks to the database directly and Row-Level Security decides what it can see; only two server routes and the backup job hold keys that get past it.</p>
  <ul class="stack" aria-label="Stack">
    <li><b>Next.js 15</b> · React 19</li><li><b>Tailwind</b> · Recharts</li><li><b>Supabase</b> Postgres · Auth · pg_cron</li>
    <li><b>Vercel</b> hosting · Cron</li><li><b>Web Push</b></li><li><b>GitHub Actions</b> CI · backup</li><li><b>Vitest</b> · PGlite</li>
  </ul>
</header>
{body}
<footer>Drawn from the code, migrations and workflows at v0.29.0 · regenerate with <code>python docs/architecture/generate.py</code></footer>
</div>"""
    return head, main

def contrast(a, b):
    def lum(h):
        h = h.lstrip("#"); rgb = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
        rgb = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
    l1, l2 = sorted([lum(a), lum(b)], reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)

if __name__ == "__main__":
    head, main = page()
    (OUT / "index.html").write_text(
        '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        + head + "\n</head>\n<body>\n" + main + "\n</body>\n</html>\n", encoding="utf-8")
    # Standalone SVGs for the README (light colours; GitHub shows them as images).
    names = {"sys": "system", "er": "data-model", "seq": "payment-capture",
             "time": "scheduled-jobs", "setup": "database-setup", "ship": "shipping", "rel": "release-flow"}
    for _, _, fn, _ in FIGS:
        one = fn()
        svg_src = one[one.index("<svg"):one.rindex("</svg>") + 6]
        svg_src = re.sub(r' style="min-width:\d+px"', "", svg_src)
        w, h = re.search(r'viewBox="0 0 (\d+) (\d+)"', svg_src).groups()
        svg_src = svg_src.replace("<svg ", f'<svg width="{w}" height="{h}" ', 1)
        slug = svg_src.split('aria-labelledby="')[1].split("-title")[0]
        (OUT / f"{names[slug]}.svg").write_text(svg_src + "\n", encoding="utf-8")
    print("wrote index.html and", len(names), "svg files to", OUT)

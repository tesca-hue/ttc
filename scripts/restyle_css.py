#!/usr/bin/env python3
"""styles.css surgery: remove dead sections (dashboard/profile/admin/password
controls), replace the old ticker with the first-party terminal styles,
and add the new component sections. Keeps the design system untouched."""
import re

CSS = "styles.css"
src = open(CSS).read()

def cut_section(src, header_pattern):
    """Remove a numbered section (from its /* -- N. NAME header to the next section header)."""
    pattern = re.compile(r"/\* -{20,}\n\s*\d+\. " + header_pattern + r".*?(?=/\* -{20,}\n\s*\d+\. |\Z)", re.S)
    m = pattern.search(src)
    if not m:
        raise SystemExit(f"section not found: {header_pattern}")
    return src[:m.start()] + src[m.end():]

# ---------------------------------------------------------------- 1. header comment
src = src.replace(
    """/* ============================================================================
   TESLA TOKEN CLUB — UNIFIED STYLESHEET
   Single CSS file for all nine pages.
   ----------------------------------------------------------------------------
   01. Design tokens          11. Markets
   02. Reset                  12. Registration
   03. Typography             13. Login
   04. Navigation             14. Dashboard
   05. Shared controls        15. Library
   06. Layout system          16. Profile
   07. Landing page           17. Administration
   08. 3D stage               18. Footer
   09. Cinematic overlays     19. Responsive rules
   10. Membership             20. Accessibility
   ============================================================================ */""",
    """/* ============================================================================
   TESLA TOKEN CLUB — UNIFIED STYLESHEET
   Single CSS file for all six pages.
   ----------------------------------------------------------------------------
   01. Design tokens          10. Membership
   02. Reset                  11. Market terminal (3 universes)
   03. Typography             12. Registration
   04. Navigation             13. Sign-in — coming soon
   05. Shared controls        14. Research hub
   06. Layout system          15. Footer
   07. Landing page           16. Responsive rules
   08. 3D stage               17. Accessibility
   09. Cinematic overlays
   ============================================================================ */""")

# ---------------------------------------------------------------- 2. remove password controls (no password fields remain)
src = re.sub(r"\.input-affix \{ position: relative.*?(?=\n/\*|\n\.field-check)", "", src, flags=re.S)
src = re.sub(r"\.strength \{ display: flex.*?\.strength-label \{[^}]*\}\n", "", src, flags=re.S)

# ---------------------------------------------------------------- 3. replace section 11 MARKETS with the new terminal styles
m = re.search(r"(/\* -{20,}\n\s*11\. MARKETS.*?)(?=/\* -{20,}\n\s*12\. )", src, flags=re.S)
if not m:
    raise SystemExit("markets section not found")

new_markets = """/* ----------------------------------------------------------------------------
   11. MARKET TERMINAL — three universes, first-party widgets only
   ---------------------------------------------------------------------------- */
.ticker-bar {
    position: sticky;
    top: 74px;
    z-index: 800;
    background: rgba(7, 9, 16, 0.92);
    -webkit-backdrop-filter: blur(12px);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
    min-height: 46px;
    display: flex;
    align-items: stretch;
}

.ticker-label {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 18px;
    border-right: 1px solid var(--border);
    color: var(--champagne);
    font-size: 0.62rem;
    letter-spacing: 0.22em;
    white-space: nowrap;
    user-select: none;
}

.ticker-label span { color: #5A6675; }

.ticker-viewport {
    flex: 1;
    overflow: hidden;
    position: relative;
}

.ticker-track {
    display: inline-flex;
    align-items: center;
    gap: 44px;
    height: 46px;
    padding: 0 22px;
    white-space: nowrap;
    animation: ticker-scroll 64s linear infinite;
    will-change: transform;
}

.ticker-viewport:hover .ticker-track,
.ticker-viewport:focus-within .ticker-track { animation-play-state: paused; }

@keyframes ticker-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }

.tk-item { display: inline-flex; align-items: baseline; gap: 10px; font-size: 0.68rem; letter-spacing: 0.1em; }

.tk-item b { color: var(--platinum); font-weight: 500; }

.tk-item .tk-price { color: var(--white); }

.tk-item em { font-style: normal; }
.tk-item em.up, .up { color: var(--positive); }
.tk-item em.down, .down { color: var(--negative); }

/* --- overview cards --- */
.mkt-overview {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
    margin-top: clamp(28px, 4vw, 48px);
}

.mkt-card { padding: 20px 22px; display: flex; flex-direction: column; gap: 16px; }

.mkt-card-head { display: flex; align-items: flex-start; gap: 12px; }

.mkt-card-head > div { flex: 1; min-width: 0; }

.mkt-card-glyph {
    width: 38px;
    height: 38px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-strong);
    font-size: 0.9rem;
}

.glyph-crypto { color: var(--cyan); border-color: rgba(54, 217, 255, 0.4); }
.glyph-us { color: var(--platinum); }
.glyph-sgx { color: var(--champagne); border-color: rgba(198, 174, 125, 0.4); }

.mkt-card-title { font-size: 0.98rem; letter-spacing: 0.04em; }

.mkt-card-title small {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.2em;
    color: #5A6675;
    margin-top: 5px;
}

.mkt-card-stats { display: grid; grid-template-columns: 1.4fr 1fr 1.2fr; gap: 10px; }

.mkt-stat { min-width: 0; }

.mkt-stat-label {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.52rem;
    letter-spacing: 0.18em;
    color: #4E5A68;
    margin-bottom: 7px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.mkt-stat b { font-size: 0.92rem; font-weight: 500; color: var(--white); white-space: nowrap; }

.mkt-stat b.sentiment-up { color: var(--positive); }
.mkt-stat b.sentiment-down { color: var(--negative); }

.mkt-card-note {
    font-size: 0.54rem;
    letter-spacing: 0.16em;
    color: #5A6675;
    border-top: 1px solid var(--border);
    padding-top: 12px;
    text-transform: uppercase;
}

/* --- terminal tabs --- */
.mkt-tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    border-bottom: 1px solid var(--border);
}

.mkt-tab {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 18px 22px;
    background: transparent;
    border: 0;
    border-right: 1px solid var(--border);
    border-top: 2px solid transparent;
    color: var(--titanium);
    cursor: pointer;
    text-align: left;
    transition: background 0.25s, border-color 0.25s, color 0.25s;
}

.mkt-tab:last-child { border-right: 0; }

.mkt-tab .mt-glyph { font-size: 1rem; line-height: 1; }

.mkt-tab .mt-name { font-family: var(--font-display); font-size: 0.86rem; font-weight: 700; letter-spacing: 0.05em; color: inherit; }

.mkt-tab .mt-sub { font-family: var(--font-mono); font-size: 0.52rem; letter-spacing: 0.18em; color: #4E5A68; }

.mkt-tab:hover { background: rgba(54, 217, 255, 0.04); color: var(--platinum); }

.mkt-tab.is-active { border-top-color: var(--cyan); color: var(--white); background: rgba(54, 217, 255, 0.05); }

.mkt-tab.is-active .mt-sub { color: var(--cyan); }

/* --- toolbar --- */
.mkt-toolbar {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    align-items: center;
    padding: 16px 22px;
    border-bottom: 1px solid var(--border);
}

.mkt-search { position: relative; flex: 1; min-width: 220px; }

.mkt-count { margin-left: auto; font-size: 0.58rem; letter-spacing: 0.16em; color: #5A6675; white-space: nowrap; }

.field--inline { margin: 0; min-width: 150px; }

/* --- interactive table --- */
.data-table--interactive tbody tr { cursor: pointer; transition: background 0.2s; }

.data-table--interactive tbody tr:hover,
.data-table--interactive tbody tr:focus-visible { background: rgba(54, 217, 255, 0.06); outline: none; }

.data-table--interactive thead th[data-sort-col] { cursor: pointer; user-select: none; }
.data-table--interactive thead th[data-sort-col]:hover { color: var(--white); }

.ref-mark { color: var(--champagne); font-size: 0.55rem; margin-left: 2px; }

/* --- instrument drawer --- */
.drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(4, 6, 10, 0.55);
    -webkit-backdrop-filter: blur(3px);
    backdrop-filter: blur(3px);
    z-index: var(--z-overlay);
    opacity: 0;
    transition: opacity 0.3s var(--ease-out);
}

.drawer-backdrop.is-open { opacity: 1; }

.mkt-drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(480px, 94vw);
    background: linear-gradient(160deg, #121926, #0B0F16 60%);
    border-left: 1px solid var(--border-strong);
    z-index: var(--z-modal);
    padding: clamp(22px, 3vw, 34px);
    overflow-y: auto;
    transform: translateX(102%);
    transition: transform 0.34s var(--ease-out);
}

.mkt-drawer.is-open { transform: translateX(0); }

.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }

.drawer-head .eyebrow { font-size: 0.6rem; }

.drawer-title { font-size: clamp(1.2rem, 2vw, 1.55rem); margin: 10px 0 6px; }

.drawer-sub { font-size: 0.62rem; letter-spacing: 0.16em; color: #5A6675; }

.drawer-close {
    width: 38px;
    height: 38px;
    flex: none;
    border: 1px solid var(--border-strong);
    background: transparent;
    color: var(--titanium);
    font-size: 1.2rem;
    cursor: pointer;
    transition: color 0.2s, border-color 0.2s;
}

.drawer-close:hover { color: var(--white); border-color: var(--cyan); }

.drawer-price-row { display: flex; align-items: center; gap: 14px; margin: 22px 0; }

.drawer-price-row b { font-size: 1.7rem; font-weight: 500; color: var(--white); }

.drawer-change.up { color: var(--positive); }
.drawer-change.down { color: var(--negative); }

.drawer-change { color: var(--titanium); font-size: 0.8rem; letter-spacing: 0.06em; }

.drawer-ranges { display: flex; gap: 8px; margin-bottom: 14px; }

.chip--sm { padding: 6px 12px; font-size: 0.62rem; }

.chip-count {
    font-style: normal;
    margin-left: 6px;
    color: #4E5A68;
    font-size: 0.58rem;
}

.chip.is-active .chip-count { color: var(--cyan); }

.drawer-chart {
    position: relative;
    height: 220px;
    border: 1px solid var(--border);
    background: #0C1017;
    margin-bottom: 18px;
}

.drawer-chart canvas { width: 100%; height: 100%; display: block; }

.drawer-chart-note {
    position: absolute;
    left: 10px;
    top: 8px;
    right: 10px;
    font-size: 0.52rem;
    letter-spacing: 0.14em;
    color: #4E5A68;
    pointer-events: none;
}

.drawer-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 18px; }

.ds-item { border: 1px solid var(--border); padding: 10px 12px; background: rgba(16, 21, 31, 0.4); }

.ds-item dt { font-family: var(--font-mono); font-size: 0.5rem; letter-spacing: 0.18em; color: #4E5A68; margin-bottom: 5px; }

.ds-item dd { font-size: 0.84rem; color: var(--platinum); }

.drawer-attribution {
    font-size: 0.52rem;
    letter-spacing: 0.1em;
    color: #5A6675;
    line-height: 1.8;
    text-transform: uppercase;
    border-top: 1px solid var(--border);
    padding-top: 14px;
}

/* --- source pills + attribution (kept from the original terminal) --- */
.market-src {
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #5A6675;
    white-space: nowrap;
}

.market-src .src-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--positive); flex: none; }

.market-src .src-dot--delayed { background: var(--champagne); }
.market-src .src-dot--error { background: var(--negative); }

.market-toolbar { display: flex; gap: 10px; align-items: center; }

.panel-head--wrap { flex-wrap: wrap; gap: 12px; }

.market-attribution {
    margin-top: 18px;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.1em;
    color: #5A6675;
    line-height: 1.8;
    text-transform: uppercase;
}

.market-panel .panel-body--scroll { max-height: 680px; overflow: auto; }

"""
src = src[:m.start(1)] + new_markets + src[m.end(1):]

# ---------------------------------------------------------------- 4. remove DASHBOARD, PROFILE, ADMINISTRATION sections
src = cut_section(src, "DASHBOARD")
src = cut_section(src, "PROFILE")
src = cut_section(src, "ADMINISTRATION")

# ---------------------------------------------------------------- 5. login section: replace with coming-soon styles
m = re.search(r"(/\* -{20,}\n\s*13\. LOGIN.*?)(?=/\* -{20,}\n\s*15\. LIBRARY)", src, flags=re.S)
if not m:
    raise SystemExit("login section not found")
new_login = """/* ----------------------------------------------------------------------------
   13. SIGN-IN — COMING SOON
   ---------------------------------------------------------------------------- */
.auth-shell--login { grid-template-columns: minmax(380px, 0.85fr) 1.15fr; }

.login-panel-inner { max-width: 480px; }

.coming-soon-panel { display: flex; flex-direction: column; gap: 22px; }

.cs-badge {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    align-self: flex-start;
    border: 1px dashed rgba(198, 174, 125, 0.5);
    color: var(--champagne);
    padding: 8px 14px;
    font-size: 0.62rem;
    letter-spacing: 0.22em;
}

.cs-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--champagne);
    animation: cs-pulse 2.2s var(--ease-io) infinite;
}

@keyframes cs-pulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(198, 174, 125, 0.45); }
    55% { box-shadow: 0 0 0 7px rgba(198, 174, 125, 0); }
}

.cs-lede { font-size: 1.02rem; color: var(--platinum); max-width: 46ch; }

.cs-copy { color: var(--titanium); font-size: 0.9rem; line-height: 1.75; max-width: 52ch; }

.cs-roadmap { display: flex; flex-direction: column; border: 1px solid var(--border); }

.cs-road {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    padding: 16px 18px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.cs-road:last-child { border-bottom: 0; }

.cs-road-no { color: var(--champagne); font-size: 0.72rem; padding-top: 2px; }

.cs-road b { display: block; font-family: var(--font-display); font-size: 0.84rem; letter-spacing: 0.05em; color: var(--white); margin-bottom: 3px; }

.cs-road span { font-size: 0.8rem; color: var(--titanium); }

.coming-soon-actions { flex-wrap: wrap; gap: 10px; }

"""
src = src[:m.start(1)] + new_login + src[m.end(1):]

# renumber: 15. LIBRARY -> 14. RESEARCH HUB
src = src.replace("   15. LIBRARY\n", "   14. RESEARCH HUB\n")

# ---------------------------------------------------------------- 6. research hub additions + cleanups
src = src.replace(
    """.doc-row.is-locked { opacity: 0.6; }

.doc-locked-note { font-family: var(--font-mono); font-size: 0.58rem; color: var(--champagne); letter-spacing: 0.12em; text-transform: uppercase; margin-top: 6px; }""",
    """.research-filters { padding: 18px 22px; margin-bottom: 26px; display: flex; flex-direction: column; gap: 16px; }

.rf-row { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }

.rf-row--filters { justify-content: space-between; }

.rf-grow { flex: 1; min-width: 240px; }

.rf-resultline { font-size: 0.58rem; letter-spacing: 0.18em; color: #5A6675; margin: 0 0 14px; }

.research-nomatch { padding: clamp(26px, 4vw, 44px); text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px; }

.research-nomatch .rn-title { color: var(--champagne); font-size: 0.66rem; letter-spacing: 0.2em; }

.research-nomatch .rn-copy { color: var(--titanium); font-size: 0.86rem; max-width: 46ch; }

.library-chips--type { align-items: center; }

.modal--reading { max-width: 720px; }

.modal--reading .modal-body { max-height: min(58vh, 560px); }

.modal--reading .modal-body h4 { margin-top: 20px; }
.modal--reading .modal-body h4:first-child { margin-top: 0; }""")

# old library toolbar (kept for the search icon); ensure the standalone toolbar block isn't duplicated visually
src = src.replace(
    """.library-toolbar {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 26px;
}

""", "")

# ---------------------------------------------------------------- 7. responsive section renumber + dead rules
src = src.replace("   19. RESPONSIVE RULES", "   16. RESPONSIVE RULES")
src = src.replace("   20. ACCESSIBILITY", "   17. ACCESSIBILITY")
src = src.replace("   18. FOOTER", "   15. FOOTER")

# remove responsive rules for deleted components (sidebar/dashboard/admin/profile)
for pattern in [
    r"\s*\.app-shell \{ grid-template-columns: 1fr; \}\n",
    r"\s*\.app-sidebar \{[^}]*\}\n",
    r"\s*\.app-sidebar \.sidebar-brand \{[^}]*\}\n",
    r"\s*\.app-sidebar \.sidebar-section \{[^}]*\}\n",
    r"\s*\.sidebar-nav \{[^}]*\}\n",
    r"\s*\.sidebar-nav a \{[^}]*\}\n",
    r"\s*\.sidebar-nav a\.is-active \{[^}]*\}\n",
    r"\s*\.sidebar-foot, \.sidebar-label \{[^}]*\}\n",
    r"\s*\.app-shell--public-header \.app-sidebar \{[^}]*\}\n",
    r"\s*\.admin-tabs \{[^}]*\}\n",
    r"\s*\.admin-select-row \{[^}]*\}\n",
    r"\s*\.admin-select-row \.ar-hide-sm \{[^}]*\}\n",
    r"\s*\.admin-detail-body \{[^}]*\}\n",
    r"\s*\.app-topbar, \.admin-tabs \{[^}]*\}\n",
    r"\s*\.timeline-item \{[^}]*\}\n",
    r"\s*\.profile-grid \{[^}]*\}\n",
]:
    src = re.sub(pattern, "", src)

src = src.replace(".ticker-bar, .app-topbar, .admin-tabs { top: 64px; }", ".ticker-bar { top: 64px; }")

# ---------------------------------------------------------------- 8. add terminal + research responsive rules (before ACCESSIBILITY header)
responsive_add = """
/* --- market terminal + research hub responsive --- */
@media (max-width: 1080px) {
    .mkt-overview { grid-template-columns: 1fr; }
    .drawer-stats { grid-template-columns: 1fr 1fr; }
}

@media (max-width: 860px) {
    .mkt-tabs { grid-template-columns: 1fr; }
    .mkt-tab { border-right: 0; border-bottom: 1px solid var(--border); padding: 14px 18px; }
    .mkt-tab.is-active { border-top-color: transparent; border-left: 2px solid var(--cyan); }
    .mkt-card-stats { grid-template-columns: 1fr 1fr; }
    .mkt-count { margin-left: 0; width: 100%; }
    .ticker-label { display: none; }
    .rf-row--filters { flex-direction: column; align-items: stretch; }
    .library-chips--type { justify-content: flex-start; }
    .doc-row { grid-template-columns: 38px minmax(160px, 1fr) auto; }
    .doc-row .dr-col--date, .doc-row .dr-col--size { display: none; }
}

@media (max-width: 560px) {
    .mkt-toolbar { align-items: stretch; flex-direction: column; }
    .mkt-search, .field--inline { min-width: 0; width: 100%; }
    .drawer-stats { grid-template-columns: 1fr; }
    .library-featured { grid-template-columns: 1fr; }
    .library-featured .lf-mark { display: none; }
    .mkt-card-stats { grid-template-columns: 1fr; }
    .ticker-track { animation-duration: 44s; }
}


"""
src = src.replace("/* ----------------------------------------------------------------------------\n   17. ACCESSIBILITY", responsive_add + "/* ----------------------------------------------------------------------------\n   17. ACCESSIBILITY")

open(CSS, "w").write(src)
print("styles.css updated:", len(src), "bytes")

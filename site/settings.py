"""The site's own settings, which site/build.py reads: its name, addresses and words, and how it is served. A change
here builds the courses again only for NAME, DOMAIN, SHARED_NAMES and SECTION_NAMES_ONLY, which questions' pages show (build.py course_key)."""

NAME = "ExamBank Scot"                                           # the site's name (its domain exambank.scot): the bar, the start page, the tab
CONTACT = "contact@exambank.scot"                                # its contact address (every address at the domain forwarded): every page's foot, About
MAKER = ["Papweer", "https://github.com/Papweer"]                # who made it, linked to their GitHub: every page's foot
ISSUES = "https://github.com/Papweer/exambank-scot/issues"       # where to report an issue (the public repo's): every page's foot
DONATE = ["Ko-fi", "https://ko-fi.com/exambankscot"]             # where to support the site, and the service's name: the bar, About
DOMAIN = "exambank.scot"                                         # its address once launched (the sitemap's)
WORKERS_HOST = "scot.exambank.workers.dev"                       # its copy on workers.dev (wrangler.jsonc's workers_dev), for networks blocking the domain
APP_ONLY = ["build", "library", "edit/", "practice/", "about"]   # the addresses kept out of search results (noindex in _headers): the app's own, which show
                                                                 #  nothing of a course (Practice's set, marking and results, About the same in every course).
                                                                 #  Not robots.txt: a blocked page already found stays in the results, its noindex unread
LAUNCHED = True                                                  # launched 2026-11-13; before, every answer said noindex (X-Robots-Tag), so search
                                                                 #  engines kept the first deploys out
# What a text several questions share is called (a question's "source:case"), by course, by its subject at any level, or
# by its family: one name, or one for each section of the exam that differs ("": any other)
SHARED_NAMES = {
    "languages": {"discursive": "Instructions", "": "Passage"},
    "n5-cantonese": "Word list", "n5-mandarin-simplified": "Word list", "n5-mandarin-traditional": "Word list", "n5-urdu": "Word list",
    "english": {"essay": "Instructions", "literary": "Instructions", "scottish": "Text", "textual": "Text", "": "Passage"},
    "economics": "Source", "administration-and-it": "Scenario", "physical-education": "Scenario",
    "philosophy": {"knowledge": "Instructions", "": "Passage"},
    "drama": {"devising": "Stimuli", "": "Instructions"},
    "biology": "Instructions", "environmental-science": "Instructions", "media": "Instructions", "modern-studies": "Instructions", "rmps": "Instructions",
    "": "Case study",
}
# The courses whose sections go by name alone, since their papers number them otherwise than in order (English's Paper 2 has
# its own Section 1 and Section 2, Higher History's Paper 2 comes first), and what their questions' labels call each part of
# a paper, where not as course.json's part_names, which the converter reads too
SECTION_NAMES_ONLY = {
    "n5-english": ["1", "Scottish text", "Critical essay"], "higher-english": ["1", "Scottish text", "Critical essay"],
    "higher-history": None,
}
# What every answer carries (_headers, as Workers sends it; site/serve.py too): a Content-Security-Policy, so nothing but
# the site's own scripts runs whatever a page holds (inline styles, the themes' and the drawings', and data
# and blob pictures are the site's own), no MIME sniffing, the address kept to the site, and HTTPS only for a year, www
# too (on exambank.scot since 2026-10-27; not preloaded: that list is slow to leave)
SECURITY = {"Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
                                       "font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; "
                                       "base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
            "Strict-Transport-Security": "max-age=31536000; includeSubDomains"}
ROOT_HEADING = "Past paper questions for N5, Higher and Advanced Higher"   # the site's start page's words: the app's (SITE.start)
ROOT_TEXT = "Sorted by topic, each with its marking scheme. Find them, practise them, or build your own papers."   # and start_page's
DESCRIPTION = ("Past paper exam questions for Scottish National 5 (N5), Higher (H) and Advanced Higher (AH) courses. "
               "Find questions by topic, practise and build custom papers from them.")   # (the site's description, for search results and shared links)
# The logo: a solid sheet, its corner turned, with the e of Playfair Display ExtraBold Italic cut out of it (the glyph's
# outline, so no font is needed), on a 24-unit square: the sheet filled and outlined (2 units, round), the fold a line
# in the background's colour carried past the sheet's edges, the e filled in it too. The bar draws it in the colour
# scheme's accent (nav.js, SITE.logo); write_icons draws it white on black for the tab and the home screen
LOGO = {"sheet": "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "fold": "M14 1v7h7",
        "e": "M10.62 15.53Q11.16 15.3 11.65 15.01Q12.14 14.71 12.51 14.37Q13.07 13.83 13.43 13.14Q13.79 12.44 13.79 11.63Q13.79 11.39 13.74 11.3Q13.68 11.21 13.56 11.21Q13.26 11.21 12.9 11.54Q12.54 11.86 12.19 12.4Q11.85 12.94 11.57 13.62Q11.29 14.31 11.11 15.04Q10.94 15.76 10.94 16.45Q10.94 17.28 11.27 17.56Q11.59 17.85 12.11 17.85Q12.44 17.85 13.02 17.61Q13.59 17.38 14.15 16.76L14.38 16.87Q14.08 17.35 13.58 17.79Q13.07 18.24 12.4 18.52Q11.72 18.8 10.9 18.8Q10.24 18.8 9.7 18.57Q9.16 18.34 8.84 17.89Q8.52 17.43 8.52 16.77Q8.52 15.96 8.78 15.14Q9.04 14.32 9.52 13.57Q9.99 12.81 10.66 12.22Q11.33 11.63 12.14 11.28Q12.94 10.94 13.88 10.94Q14.57 10.94 15.05 11.23Q15.52 11.53 15.52 12.15Q15.52 12.7 15.22 13.18Q14.92 13.66 14.4 14.06Q13.89 14.47 13.25 14.78Q12.61 15.1 11.94 15.33Q11.26 15.56 10.61 15.69Z"}

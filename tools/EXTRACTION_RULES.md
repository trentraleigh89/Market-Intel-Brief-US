# Extraction brief (shared by all extraction agents)

Goal: turn Life Fitness / Hammer Strength (LF/HS) daily intel notes stored in Google Drive into structured JSON for a sales-rep market intel web page. Accuracy beats coverage. Never invent facts, places, dates, URLs or numbers. Copy facts only from the note text.

## Source
Google Drive folder "Intel" id 1Q-5xAYwCqOAgpgfD48fXH58h3z6MAHzE. Use ONLY direct-child markdown files (query: parentId = '1Q-5xAYwCqOAgpgfD48fXH58h3z6MAHzE' and mimeType = 'text/markdown' plus a createdTime or title-date filter). Ignore subfolders, png/html/txt files, and anything about trading cards, Pokemon, sports cards, Card Watch, or personal topics.
Use mcp__Google_Drive__search_files (set excludeContentSnippets true, pageSize 100, follow nextPageToken) then mcp__Google_Drive__read_file_content for each note. Load those tools with ToolSearch "select:mcp__Google_Drive__search_files,mcp__Google_Drive__read_file_content" first.
Note dates come from the filename prefix (YYYY-MM-DD) or the frontmatter `date`.

Two note styles exist:
- Frontmatter notes: fields date, company, parent, segment, tier, type (watch | threat | flag | opportunity | win | newsletter...), link, internal, tags, source_bot (Rival = competitive), then "# headline", body, "Why it matters for LF/HS:", "Source:".
- Older "YYYY-MM-DD - Company - Title.md" notes with free-form text. Same treatment.

## Output: one JSON object per line (JSONL) written with the Write tool to the file path you are given. Fields:
- id: Drive file id
- date: "YYYY-MM-DD"
- kind: "comp" if the note is about an equipment/fitness-tech COMPETITOR of LF/HS (source_bot Rival, tier 1/2 competitor, or company is one of: Technogym, Matrix, Johnson Health Tech, Precor, Peloton, EGYM, Rogue, Sorinex, Nike Strength, Jordan Strength, Dimension 6 Fitness (the Nike licensee that makes and sells Nike Strength), Eleiko, Keiser, Assault Fitness, Nautilus, Core Health & Fitness, Star Trac, StairMaster, Freemotion, iFIT, Torque, Gym80, Panatta, Booty Builder, Speediance, Beyond Power, VALD, Woodway, Concept2, Hoist, Watson, Dynamic Fitness, Les Mills equipment partners, Origin, Escape, Jordan, Primal, BH, SportsArt, Shua, Impulse, Newtech, True, Cybex is LF/HS's own brand so NOT comp). Otherwise "intel" (operators, customers, industry data, trends).
- competitor: canonical competitor name when kind=comp (e.g. "Matrix (Johnson Health Tech)", "Precor (Peloton)", "Technogym", "EGYM", "Rogue", "Sorinex", "Nike Strength", "Core Health & Fitness", "Eleiko", "Keiser"), else null
- company: main company/account named (operator, brand, school, team), string
- headline: one declarative sentence, max ~20 words, AP style, no em dashes. Use the note's headline, tightened if needed.
- summary: 1-3 sentences of the key facts (who, what, where, when, how much) from the note. AP style. No em dashes.
- soWhat: the note's "Why it matters for LF/HS" text (tightened, 1-2 sentences), or null
- talkTrack: one short sentence a rep could say to the account, grounded only in the note facts; null if not natural. No hype words.
- segment: exactly one of health-clubs, hospitality, multi-unit, performance, campus-rec, military, industry (use industry only for cross-segment trend/data/regulation pieces). YMCA, community rec, boutique, franchise operators -> health-clubs. Pro/college athletics, S&C -> performance. Student rec centers -> campus-rec. Apartments, senior living, student housing -> multi-unit (housing only: multi-site gym operators and franchise groups are health-clubs). Private country, golf, yacht and member clubs -> private-clubs. Hotels, resorts, cruise -> hospitality. Armed forces, MWR, tactical -> military.
- signal: one of opening, renovation, capital (M&A, PE, funding, bonds, earnings, bankruptcy), rfp (bids, procurement, contracts), trend (data, surveys, reports, programming shifts), launch (product launch), install (equipment install or win), pricing, partnership, promo (newsletters, sales, marketing campaigns), leadership (exec moves, hiring, org), policy (law, regulation)
- priority: "flag" if the note type is flag/threat with high stakes or says FLAG; "watch" for watch/threat; "info" otherwise. Keep it honest: most items are watch or info.
- country: ISO-2 country code where the event happens if stated (US, CA, GB, DE, AU, ...), "GLOBAL" if multi-country/global, null if unknown
- state: 2-letter US state or Canadian province code ONLY if the note states the city/state/province explicitly (e.g. "Carrollton, Texas" -> TX). Else null. Never guess from company HQ.
- city: city if stated, else null
- sourceName: publisher name (e.g. "Health Club Management", "PR Newswire")
- sourceUrl: the exact URL from the note's link/Source line. If none, null.
- confidence: "high", "medium" or "low" as stated in the note; if the note does not state it, "high" when there is a specific article URL, "medium" when "search summary" or paywalled/headline-only, "low" if no URL.
- internal: true if the note says internal: yes/true or "Internal only: Yes", else false. EXCEPTION (owner rule, Dec. 28, 2026): Dimension 6, Nike Strength, Precor and Peloton news is public. Set false and include it, commercial and consumer, using the facts on its public source page. Name the brand; never write "a sportswear brand"
- tags: 1-3 short uppercase tags from the note facts (e.g. "HVLP", "LUXURY", "NEW-BUILD", "CONVERSION", "BRAND STANDARD", "WELLNESS", "D1/D2/D3", "PRO SPORTS", "RECOVERY", "PILATES", "STRENGTH", "CONNECTED", "RFP", "BTR", "SENIOR LIVING", "YMCA", "FRANCHISE", "PE")

Write valid JSON per line, UTF-8, straight quotes inside strings escaped. Skip notes that are pure housekeeping (hub updates, reports about the bot, previews, "Missed" notes with no news, CMO brief roll-ups). If two notes are clearly the same story, keep both lines; dedup happens later.

When done, reply with: number of notes found in your window, number written, number skipped and why (short), and any notes you could not read.

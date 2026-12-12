# Local Table

Find local markets in New York City, see the real cost of a booth, and know how many you must sell to break even.

Built at the Claude Community x Tavily Build Day, New York, December 12, 2026. Track 2: Main Street.

## How it works

0. The owner types products, or uploads a price list. Claude reads a CSV, PDF or photo into the table.
1. Tavily searches the open web and a short list of NYC market organizers.
2. The app reads the organizer pages, and the application forms and price sheets that they link to.
3. Claude turns the pages into costs, rules, outdated prices and open questions. Each has an exact quote.
4. Code checks that each quote is on its page. A cost that fails the check becomes a question for the organizer.
5. Code calculates the break-even. Claude does not do the math.
6. Claude drafts answers to the application form from the owner's own facts.

## Preview feature

"Notify me when it opens" on closed markets is a mock. It shows the planned flow. No monitor runs, and no alert is sent.

## Live run limit

On Vercel, the site allows 10 live searches, 10 drafts and 10 uploads in total. Then it shows saved results. `LIVE_RUN_LIMIT` changes the number. `/api/runs` shows how many are used. The slots are files in a private Vercel Blob store, below `runs/`.

## Run

Set `TAVILY_API_KEY` and `ANTHROPIC_API_KEY` in your local Next.js environment file. Then run:

    npm install
    npm run dev

`data/saved.json` holds one real run. The app shows it, with a label, if the live search fails.

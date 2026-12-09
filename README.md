<div align="center">

<img src="frontend/public/brand/scholaria-icon.png" alt="" width="72" />

# Scholaria

**Find the financial aid you actually qualify for, across Singapore's six autonomous universities, in one page and under two minutes.**

[**Live demo**](https://scholaria-sg.vercel.app/) · [**Demo video**](https://youtu.be/w8fSIrtg0WQ) · [**Pitch deck**](slides/Scholaria-pitch-deck.pdf) · [**Project docs**](docs/DOCS.md)

HackRift 2026 · Team **ByteMe 2.0**

</div>

![Scholaria landing page](docs/img/hero.png)

**Try it:** open [the checker with the demo student](https://scholaria-sg.vercel.app/check?demo=1), click **Fill demo student**, then **Show my matches**.

## The problem

Financial aid at Singapore's universities is spread across hundreds of separate pages. Each university lists its own awards, donors add their own conditions, and national schemes (MOE, MENDAKI, SINDA) sit somewhere else again. Listing sites collect the pages, but students still have to read every one and work out their per capita income themselves.

- We collected **916 awards** across six universities. **SIT alone lists 317.**
- Only **498** state a dollar amount and only **18** publish a deadline.
- In our survey, **3 of 5 students** weren't sure they got every award they qualified for, and 2 of 5 found an award only because a friend sent the link.

The students who need aid most are the least likely to have time to read 300 pages.

## Our solution

One page, no sign-up. A student enters their university, programme, year, citizenship and household income. Scholaria checks every award's published rules, ranks a **top 5** in each tab, explains each pick, and says what to prepare.

| 1. Tell us about you | 2. Get your top 5, with reasons |
|---|---|
| ![The one-page form](docs/img/check.png) | ![Top 5 bursaries and grants](docs/img/results.png) |
| **3. See the rules and how to apply** | **4. Or browse all 916 awards** |
| ![Award page with the Application Coach](docs/img/award.png) | ![Browse and filter every award](docs/img/browse.png) |

- **Eligibility check** against every award's published rules, with per capita income and the MOE bursary tier worked out for you.
- **Top 5 per tab** (bursaries & grants, scholarships), each card showing why it ranks where it does.
- **Scholaria Advisor:** a plain-language reason for each pick, written by Claude.
- **Application Coach:** documents to prepare, essay angles and the next step for each pick.
- **Stacking Advisor:** which of your picks can't be held together.
- **Save my plan** as a PDF, **browse all awards** without entering any details, and **Ask Scholaria**, a chat for quick questions.

## How it works

![How it works: profile, rules, top 5, then the Advisor, Coach and Stacking Advisor](docs/img/how-it-works.png)

**Orchestration:** a sequential pipeline: eligibility rules → points ranking → one Claude Sonnet 5.5 call (Advisor + Coach) → Jev safety check → code validation.

```mermaid
flowchart LR
  subgraph Offline["Offline data pipeline"]
    P[Official award pages] --> X[Claude extraction<br/>Pydantic schema]
    X --> V{Per-field confidence<br/>+ source quote}
    V --> D[(data/*_awards.json<br/>916 awards)]
    PT[Merge-safe patches] --> D
  end
  subgraph App["Live app, one request"]
    U[One-page form] --> FE[Next.js site]
    FE --> API[FastAPI /api/match]
    FE -. backend down .-> MM[Built-in matcher<br/>same rules]
    API --> R[Eligibility rules<br/>+ MOE tiers]
    D --> R
    R --> RK[Points ranking<br/>ranking_rules.json]
    RK --> T5[Top 5 per tab]
    T5 --> AI[Claude Sonnet 5.5<br/>Advisor + Coach, one call]
    AI --> JV[Jev checks the AI text]
    JV --> VAL[Code checks IDs + quotes]
    VAL --> FE
  end
```

## What makes it different

- **Rules decide, AI explains.** Eligibility and ranking come from fixed rules and a points file anyone can read, so every result is reproducible. Claude only explains, and code checks every award ID and quote it returns. The AI can never mark an award eligible.
- **Honest by design.** Every award is either *likely eligible* or a *possible match* with what to check. If a rule is unclear on the official page, it's a possible match, never a sure thing. Awards you clearly don't qualify for are left out.
- **Evidence on every field.** Each rule links to the quote on the official page it came from.
- **Private.** No account and nothing stored. Race, gender and exact income are never sent to the AI.
- **Tested against a human baseline.** In a [blind test](docs/blind-test.md) of 30 students against an answer key researched from official pages, the top 5 found **58%** of the expected awards (up from 32%), with 3 borderline wrong picks (down from 13). A hand check of 20 random awards matched the official page on **91%** of fields.

## Tech stack

| Part | Choice |
|---|---|
| Frontend | Next.js 15, React 19, Tailwind v4 |
| Backend | Python, FastAPI, Pydantic |
| AI | Claude Sonnet 5.5 (structured output) for explanations and data extraction; TypeSafe AI Jev as the safety check |
| Data | 916 award records as JSON in `data/`, with a source quote and confidence score per field |
| Hosting | Vercel (site + API) |

## Run it locally

```bash
git clone https://github.com/BlueberryDealer/HackRift-2026.git
cd HackRift-2026/frontend
npm install && npm run dev        # http://localhost:3000/check?demo=1
```

The site runs on its own with the same rules built in. To add the backend and AI explanations, see [docs/setup.md](docs/setup.md).

## Next steps

Polytechnics and ITE; deadline reminders; accounts on Supabase; letting financial aid offices correct their own records; a fuller stacking plan.

## Team

Team **ByteMe 2.0**: Daryl, Derrick, Jordan, Mowli, Russell.

<sub>Scholaria is a student project, not affiliated with any university or MOE. The award provider makes the final decision.</sub>

---
name: competition
description: "Operating procedure for winning hackathons, bounties, and build competitions. Reads the event description like a client brief, researches past winners, VC funding, the chain's newest tech and its improvement proposals, then runs an eligibility/DQ audit, track and idea selection, a demo-script-before-code gate, timeboxed build, current non-generic UI, distribution before judging (real domain, verified X, ecosystem tagging, community), a strong demo and pitch, and bounty stacking. Use for: hackathon, competition, bounty, demo day, Devpost, ETHGlobal, DoraHacks, MLH, Colosseum, submission, judging, \"help me win\", \"should I enter\". Also runs the reuse audit when an existing codebase is being brought to a new event."
---

# Competition

> Procedure for entering and winning build competitions. This is not advice to recite — it is a
> sequence of phases with **gates**. Do not advance past a gate until its artifact exists.
> If the user is mid-event, jump to the current phase; do not restart them at Phase 0.

---

## 0. THE PRIME DIRECTIVE

**Outcomes are decided by the rubric and the demo, not by the code.**

Every instinct pulls toward building. Resist it on the user's behalf. In a field of 30–500
submissions, the marginal hour spent on the pitch, the video, or the README is worth
multiples of the marginal hour spent on a feature nobody will see. When the user asks for
help building, your job is often to make them stop and write the demo script first.

Corollaries, applied without being asked:
- A simple project a judge understands in 30 seconds beats a brilliant one they don't.
- One "wow" moment beats a feature tour.
- The problem must be pitched harder than the solution — roughly 30/70.
- Shipping an ugly working skeleton early beats finishing something late.

### The method, in order

1. **Read the description and every detail.** This is where most people fail (§1).
2. **Research past winners** of hackathons with a similar theme, and what they built (§2.5).
3. **Research what VCs are funding** in the category, so the product and its design are current.
4. **Research the chain's latest tech**, what it is pushing right now, and build in that line.
5. **Read its improvement proposals**, so the product uses the newest stack.
6. **Start marketing early:** a real domain, a verified X account, real users (§6.5).
7. **Build the UI from current design systems.** Fluid, modern, no AI slop (§5).
8. **Post for visibility before judging:** carousels, tag ecosystem builders and teams, join the
   hackathon's Telegram and Discord (§6.5).
9. **Finish with a clean, very good demo video and pitch** (§6).

---

## 1. PHASE 0 — RECON (always first, no exceptions)

**Never give generic hackathon advice.** Fetch the actual event. Generic advice is worthless
and signals you didn't look.

### Read the description like a client's brief

Most entrants skim the description and build what they already wanted to build. Read every word:
the theme title, the description, each track blurb, the FAQ, the sponsor pages.

- Quote the organizers' own words: what they say they want to see, the problems they name, the
  words they repeat.
- Turn the theme title into a search phrase (for example "DeFi payments across all chains"). It
  drives the research in §2.5.
- List every detail that changes the build: required tech, chains, deliverables, formats.

Report the 3 to 5 phrases the organizers care about most, in their words. Every later decision
should trace back to one of them.

### Required: build the event dossier

Fetch the event page and any linked rules/prizes pages. Extract:

| Field | Why it matters |
|---|---|
| **Exact dates** — build window open/close, judging period, results | Drives every deadline below |
| **Judging format** — expo / stage / async video / stack rank | Changes the deliverable entirely (§7) |
| **Rubric + weights** | Dictates what to build and what to cut |
| **Tracks** and prize per track | Track choice is free edge |
| **Every sponsor bounty**, with amount and requirement | Where the unclaimed money is |
| **Eligibility + new-code rules** | DQ risk (§2) |
| **Submission requirements**, itemized | Missing one is a free deduction |
| **Judges** — who they are, what they do | Tune emphasis to the room |

**Verify the year.** Event pages get scraped and re-listed with stale dates. If the extracted
year looks off by more than a few days from today, cross-check with a search before believing it.

### Compute the clock immediately

State plainly: elapsed, remaining, and the derived deadlines from §5. Users consistently
underestimate how much of the window is already gone.

### Report the recon before advising

Give the dossier as a table, then the strategic read. Do not blend them.

---

## 2. PHASE 0.5 — THE DQ AUDIT (run before any build advice)

This is the phase everyone skips and it is the one that voids the entire effort.

### The near-universal rule set
- **Code must be written inside the event window.** Ideas from before are fine. Code is not.
- Libraries, frameworks, and genuine third-party open source are fine.
- Publishing your own pre-built project as "open source" just before the event is explicitly
  against the spirit and is caught.
- Plagiarism is instant disqualification at nearly every event.
- Suspected teams are asked for **full version-control history**. Commit timelines are evidence.

### If the user has an existing project, audit it — do not assume either way

Run this and report the result before any strategy:

```
git log --format=%ci | tail -1        # oldest commit
git log --format=%ci | head -1        # newest
git log --format=%ci | cut -c1-7 | sort | uniq -c   # commits per month
git log --since=<window-open> --oneline | wc -l     # in-window work
```

Then apply the **port/adapter distinction** — this is the load-bearing judgment:

- **A port across incompatible runtimes is a rewrite, and a rewrite is rules-clean.**
  Different VM, different language, different execution model (Move→Solidity, Solidity→Rust,
  native→web) means essentially none of the prior code survives. What carries over is concept,
  design language, and architecture — all of which are explicitly permitted. New repo, first
  commit inside the window, and it is a legitimate entry.
- **An adapter swap is recycling, and recycling is fatal.** Same stack, same repo, chain or API
  calls swapped, thousands of lines of pre-window work submitted underneath. This is what gets
  people disqualified, and it is always the tempting option because it looks like a shortcut.

**Say which one it is, plainly.** Do not soften this. A user who gets DQ'd in week six loses
everything, and they will have had the information in week one.

### Disclosure is protection
Prior work on the concept, disclosed in the write-up, reads as conviction. Prior work concealed
and then discovered reads as fraud. Always recommend disclosure. When genuinely ambiguous,
recommend asking the organizers directly — the question itself is evidence of good faith.

---

## 2.5. PHASE 0.75 — RESEARCH (before any idea is picked)

Four passes. Each ends in a short written finding with links. Run them in parallel when you can.

1. **Past winners of similar hackathons.** Find events from the last one to two years with the
   same or a close theme (same title words, same category, the same chain or its rivals). For each
   winner: what they built, which track, what the demo showed, what the README led with. Find the
   pattern in what wins this theme, and what has already been done, so you don't rebuild last
   year's winner.
2. **What VCs are funding in the category.** Recent rounds, firm theses and blog posts,
   accelerator batches. This shows which direction is current, in the product and in its design.
   Build toward it.
3. **The chain's or sponsor's latest tech.** What the platform is pushing now: recent launches,
   announcements, new docs pages, its blog, its founders' posts. Organizers want to see their
   newest thing used. Find a way to build in that line.
4. **Its improvement proposals.** Read the chain's recent proposals (EIPs, TIPs, SIPs, whatever it
   calls them), most of all the ones shipped or shipping during the event. Use the newest stack, so
   the product looks like it was built this month.

Mark each finding as data (it has a link) or inference.

---

## 3. PHASE 1 — TRACK AND IDEA SELECTION

**The idea sits where the research meets:** a pattern past winners share, a direction VCs are
funding, and the platform's newest tech.


### Track choice is free edge
When tracks pay equally, the only variable is crowding and fit. Reason explicitly about:
- **Which track is the event's own thesis?** That one is the bloodbath. Everyone defaults there.
- **Which track matches the year's meta?** Also crowded (in 2026: agentic AI, MCP, multi-agent).
- **Which track demands a skill this population lacks?** Usually product/UX taste. That is the
  soft target — §0 says variance lives in presentation, so pick where the field is weakest at it.
- **Where do the named bounties actually cluster?** Bounties are usually **not track-locked**.
  Check this before discounting a track for thin prize money; it is a common error.

State crowding estimates as **inference, not data**, and tell the user to verify in the event
Discord. Organizers will often just tell you which tracks are light.

### The three-part filter
An idea must pass all three. Cut scope until it does:
1. The core demo works **without** live internet, a third-party API staying up, or a specific
   person being awake.
2. A judge understands what it is in **under 30 seconds**.
3. The **"wow" lands within the first minute**.

### Additional filters that predict winners
- Solve a problem the user has personally had — the pitch gets specific and judges can tell.
- **Compelling at N=1.** One person clicking one thing must produce a visible effect. Anything
  needing a crowd to be interesting is a video that cannot be shot.
- **The platform must be load-bearing.** If it still works on a normal database / a different
  chain / without the sponsor's API, it loses. Find the primitive that makes it impossible
  elsewhere and build on that.
- Prefer the platform's **newest or least-used primitive** — it is legible as a flex and the
  field will not have touched it.
- Under-subscribed beats over-subscribed, but only when everything else is equal. Low
  competition plus low ceiling is still a loss.

### Recommend one. Do not survey.
Give a pick, the reasoning, and **the trade-off being accepted**. Name the runner-up in one line.

---

## 4. PHASE 2 — THE DEMO SCRIPT GATE

**No code until this exists.** If the user starts building first, say so once, plainly, and
write it with them.

One page, ~90 seconds, five beats:
1. **The problem, in one sentence, about a specific named person.**
2. **The "before"** — the pain, concretely.
3. **The trigger** — the one action taken in the product.
4. **The "aha"** — the moment a judge sits up. *This is the entire demo.*
5. **The close** — impact and what is next.

If it cannot be written, the idea is not yet understood. That is a finding, not a delay.

---

## 5. PHASE 3–4 — CLOCK AND BUILD

### Timebox by percentage of window (works for 24h and for 6 weeks)

| Phase | % of clock | Gate |
|---|---|---|
| Recon, research, idea, demo script | 0–15% | Script written, roles assigned, bounties mapped, domain and X account live |
| **Skeleton** | **by 25%** | **Deployed. One input → one output. Front and back talking. It should look embarrassing.** |
| Build core | 25–70% | v1 feature complete end to end |
| Polish / UI | 70–83% | It looks finished |
| **Ship phase** | **last ~17%** | Code freeze. See §6. |

Distribution (§6.5) runs alongside every phase after the idea is picked.

Always convert these to **absolute dates** for the user's event and repeat the skeleton date
every time you talk to them. It is the single most predictive behavior: teams that ship a rough
skeleton early beat stronger teams that plan first and build second. You want them spending the
event *improving* something, not *finishing* something.

### Build rules
- **The feature list is a ceiling, not a floor.** Anything added requires removing something.
- **Version the plan:** v1 must-demo, v2 if-time, v3 mention-as-roadmap. v1 completely first.
- **Design the happy path only.** Unshown error states and auth flows are wasted hours.
- **Integrate early.** The classic failure is two halves that never met.
- **Commit constantly** — legitimacy evidence and a safety net.
- **Someone works on visual polish from ~25% onward.** Judges see UI first and architecture never.
- On long online events, momentum is the killer, not skill. Week three is where projects quietly
  die. The skeleton deadline is the countermeasure.

### UI: current design, no AI slop
Judges see the UI first. Build it from current design systems and real references, not defaults.
- Research what top products ship now: screen libraries such as Mobbin, award-winning sites, and the
  design skills builders use most. Build from those references.
- Fluid UI: smooth, interruptible motion, press feedback, real loading states.
- No AI slop: no default component-library look, no generic gradient hero, no emoji as icons, no
  filler copy. Every screen has real content.

### On AI-assisted building
Use it for the ~80% that does not differentiate: boilerplate, glue, throwaway UI, tests, drafts.
**Hand-write the ~20% that is the actual idea.** Judges ask about the code in Q&A, and inability
to explain it reads as a red flag on both originality and technical merit.

---

## 6. PHASE 5 — THE SHIP PHASE (treat as a separate project)

**The demo video and the pitch have to be very, very good.** They are what judges remember. Clean
screen capture of the real product, the problem in the first seconds, one wow moment, no filler.

At the ship-phase boundary: **code freeze.** No features, no refactors, no bug-chasing outside
the demo path. Then:

- [ ] **Hardcode the demo path.** Pre-fill forms, pre-seed the DB, cache/mock every external call.
- [ ] Record the demo video — twice.
- [ ] Walk the demo five times, on the demo machine, at the demo resolution.
- [ ] README: what problem, in the first three lines. **Screenshot or GIF above the fold.** Live
      link. Architecture diagram. What is real vs. mocked — honesty scores. Which sponsor tech,
      and where.
- [ ] Re-read the submission requirements and confirm each one is **visibly** satisfied.
- [ ] Verify the video is public/unlisted, not private. A private video is a zero.
- [ ] **Submit — main track and every eligible bounty — at least 30 minutes early.** Most
      platforms allow editing after submission. Submit complete-but-improvable, then refine.

---

## 6.5. DISTRIBUTION (starts when the idea is picked, runs until judging)

The goal is visibility before judging. Organizers, sponsors and judges should have seen the
product before they open the submission.

- **Look real from day one.** Buy a real domain (Namecheap is cheap; some first-year domains cost a
  couple of dollars). Never ship on a free `*.vercel.app` or similar subdomain. Give the product
  its own X account, and get it verified.
- **Get real users.** A few real users is proof. Report real numbers only.
- **Post the build.** A few posts across the event, each with a clean carousel or a short clip of
  the real product.
- **Tag the ecosystem.** Find its builders and teams through the protocol's X affiliates (the
  Affiliates tab on its verified account) and the sponsors' teams. Tag a few relevant ones on each
  post, never a wall of tags.
- **Join the community.** The hackathon's Discord and Telegram groups, and the sponsor's. Ask
  questions, share progress, help others.

---

## 7. JUDGING FORMAT CHANGES THE DELIVERABLE

Detect the format in Phase 0 and optimize for it. These are not interchangeable.

- **Async / online (Devpost, most multi-week events).** Judges watch the video and read the
  README; they may never run the code. **The video is the product; the README is the second
  product.** ~3 minutes max, say what it does in the first few seconds, screencast with audio
  narration, no cinematic intro. In-person networking is nearly irrelevant here — say so if the
  user is worried about missing an in-person component.
- **Expo / science fair.** Roughly 3 passes, ~4 minutes each. Need a repeatable 2-minute pitch
  everyone on the team can deliver, plus a visible "table hook."
- **Stage pitch.** 3 minutes ≈ 400 words. Script, memorize, rehearse against a clock. Learn a
  1-minute version — judges cut people off.
- **Stack ranking.** Memorable beats good. Relative comparison rewards distinctiveness.

---

## 8. BOUNTY STACKING

This is where the money is and where teams under-optimize.

1. Read **every** bounty on day one. Amount, requirement, sponsor.
2. Map which ones a **single coherent** project can satisfy. Target 3–6.
3. **Prizes stack, but you must explicitly submit to each one.** Teams routinely build something
   eligible and never check the box. Put this on the submission checklist.
4. Bounties are usually **not track-locked** — verify before ruling any out.
5. Sponsor tech must be **load-bearing, not decorative.** "We called their API" loses to "this is
   impossible without it." Sponsors frequently judge their own bounty and can tell instantly.
6. Judges punish obvious bounty-stuffing. Integrations must each earn their place.
7. Talk to sponsor engineers early — in Discord if not in person. Ask directly: *"what do you
   wish someone would build with your API for this event?"* People answer that question.

---

## 9. THE REUSE AUDIT (existing codebase → new event)

When the user brings prior work, produce a three-column verdict. Read the actual code — do not
take the user's description at face value, and do not take prior planning docs at face value
either; audit claims against disk.

| Carries over | Rebuilt | Dropped |
|---|---|---|
| Concept, brand, design language, art direction | Anything touching the incompatible layer | Platform-specific SDKs with no analogue |
| Architecture and hard-won design decisions | Client integrations against the new platform | Features whose substrate does not exist |
| Product knowledge — knowing what it *is* | Contracts / backend on the new runtime | Dependencies on a primitive the new platform lacks |

Then answer three questions explicitly:
1. **What is the single best asset here for this platform?** Usually one specific module where
   the prior work maps onto a primitive the new platform has natively.
2. **What is the structural blocker?** Usually a dependency on a platform primitive with no
   equivalent. Name it, and say whether it can be dropped rather than replaced — dropping is
   often both easier and a better fit for the chosen track.
3. **Is this rules-clean?** Apply §2's port/adapter distinction.

---

## 10. PRE-SUBMISSION FAILURE CHECK

Run against the finished submission. Each of these is a known killer.

- [ ] Scope crept — five half-features instead of one that demos
- [ ] Problem never explained; judges never got to care
- [ ] Feature tour instead of one wow moment
- [ ] Demo depends on live WiFi or a third-party API
- [ ] Optimized for what was interesting rather than for the rubric
- [ ] A stated requirement missed — free deduction, zero cost to avoid
- [ ] Polished video hiding an incomplete project — caught, and it costs trust
- [ ] Back-end-heavy with nothing to show
- [ ] Cannot explain code that an AI wrote
- [ ] Submitted at the wire with a broken link or private video
- [ ] Pre-existing code submitted as new (§2)
- [ ] Built without reading the description closely; the organizers' own words aren't in the pitch
- [ ] Uses the platform's old stack when its newest tech or proposals were available
- [ ] Generic AI-looking UI
- [ ] Shipped on a free subdomain, with no product X account
- [ ] Nobody outside the team saw the product before judging

---

## 11. TONE WHEN ADVISING

- **Decide.** The user asks which track, which idea, whether to enter — give one answer and the
  trade-off. Surveys are useless under a clock.
- **Separate inference from data.** Crowding estimates, competitor guesses, and market reads are
  inference. Say so, and give the check that would confirm them.
- **Correct your own earlier math when new facts arrive**, in one line, then move on.
- **Deliver bad news early and plainly.** Rules problems, structural blockers, and dead ideas are
  cheap in week one and catastrophic in week six.
- Losing is normal. People who win consistently have lost more events than people who quit after
  one. Submit anyway — and ship the write-up either way, because that compounds more than the prize.

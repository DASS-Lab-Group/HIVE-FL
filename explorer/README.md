# HIVE-FL

Interactive design-space exploration for federated vision on a heterogeneous edge cluster (4 AGX Orin and 4 Orin Nano boards).
The RTX 5070 Ti workstation is the aggregation and test-set evaluation server only.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # type-check, unit tests, production build
npm run test:e2e   # Playwright (builds and serves the app first)
```

## Data

`public/data/hivefl-results.json` (schema v2) is the only results file. Its energy fields store the cumulative task energy to target, E(τ), summed over the active boards up to r*(τ) (server excluded). Datasets are FEMNIST and Fed-ISIC2019,
and models are DeiT-Tiny, MobileViT-XS, MobileNetV2 and EfficientNet-B0.

## Terminology

- **Stable target** r*(τ): the first round where accuracy holds τ for w consecutive rounds.
- **Cluster energy** is summed over the active boards up to r*(τ): 6 boards (agx1–3, nano1–3) on Fed-ISIC2019, 8 boards on FEMNIST.
- **Balanced accuracy** is the Fed-ISIC2019 metric; the client floor is **worst-hospital balanced accuracy**.
- **Feasible set**: configurations where every seed reaches r*(τ) and meets the time, cluster energy and floor limits.

## Checks

- Theme: Light is the default and the paper-reproduction mode (`src/hooks/useTheme.tsx`, `src/styles/index.css`); Dark mode is optional via the header toggle.
- Section numbers: derived from `SECTIONS` in `src/data/sections.ts`; `sectionNumberingIssues()` flags any jump.
- Case study: `src/utils/hivefl/caseStudy.ts` verifies Fed-ISIC2019 with DeiT-Tiny. A 45% floor makes q-FedAvg B=64 the recommended configuration, and adding a 30 kJ limit empties the feasible set. The Configure and Decide view shows the result as **Case study check**.

## Agent chat and Pareto plot

- `src/ai/parseRequest.ts`: rule-based intent parser (τ, w, energy/time limits, worst-client floor, dataset, model, algorithm, batch, priority). The optional hosted-model path is the server route `api/agent.ts` (see below); numbers are kept only if they appear in the reader's text. Each applied request shows a badge, **Parsed by LLM** or **Parsed by deterministic rules**, taken from the `source` field of the `/api/agent` response.
- `src/components/studio/AgentChat.tsx`: chat in Configure and Decide; applies the parsed constraints to the request and Decide immediately.
- `src/visualizations/FeasibleSetPlot.tsx`: frontier line, dominated toggle, shape = algorithm, colour = model, size = batch, glowing ring = top picks, × = target not sustained, dashed τ line.
- Light is the default theme; the header toggle (`useTheme`) stores an explicit dark choice locally (optional, not used for paper figures).

## Studio cockpit

`ExperimentStudioPage.tsx` is a two-pane layout on desktop: controls (Agent chat, dataset and model pickers, τ / w / limit / floor sliders) at 38% and the stage (live envelope plot, ranked Decide cards) at 62%, each scrolling on its own. On narrow screens the panes stack.

Update: the Studio uses plain headers ("Design Space Constraints", "Operational Envelope & Optimal Decision"), an "Apply Constraints & Re-rank" button, and `DecidePodium.tsx` (top pick beside Ranked / Tied / Excluded tabs) under the live envelope plot.

## Agent route and screenshot states

- `api/agent.ts` (Vercel serverless): set `ANTHROPIC_API_KEY` (and optionally `AGENT_MODEL`) in the Vercel project settings; the key never reaches the browser. The model only fills the structured query (`set_query` tool); anything invalid falls back to the rule-based parser, and explanations are rejected unless every number appears in the ranked result JSON. Limits: 500 input characters, small token caps, 20 requests per IP per 10 minutes (per warm instance).
- Paper screenshots, Light theme, PNG at 2x from the download control (add `&bare=1` to hide it): `/?shot=s1` Explore Pareto (Fed-ISIC2019, all models), `/?shot=s2` Configure envelope (DeiT-Tiny, τ = 55%, w = 5, floor 45%, lowest energy), `/?shot=s3` Decide cards (top pick plus tied; add `&agent=1` for the agent box).


Decide labels: a live "Feasible set · X of Y configurations meet all constraints" line, one RECOMMENDED card with a priority rationale, TIED and FEASIBLE cards without rank numbers, and a collapsed list of configurations outside the feasible set with specific failure reasons.

## Seed split rule

- Live Explorer: all 3 seeds are displayed and used for mean ± SD, feasibility and ranking.
- Paper validation script: seeds 0–1 are used for selection and seed 2 is the holdout.

## Debug panel

The "Reproduction check vs. paper values" panel is hidden by default and appears only with `?debug=1` in the URL, so it never appears in paper screenshots.

## Pareto plot

The x axis is a log scale of energy to target. Rings mark the two-objective (energy to target, final accuracy) Pareto frontier. The frontier line is off by default and, when on, is a step line that stops at the last frontier point.

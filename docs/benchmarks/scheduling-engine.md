# Scheduling engine benchmarks (Increment 3, steps 3 and 4)

Reproduce with `npm run bench:scheduling` (opt-in, skipped by `npm test`). Workloads are deterministic (`src/core/scheduling/__tests__/workloads.ts`), starting Tuesday 1 Dec 2026 09:00 America/Chicago.

Environment: node 26.13.0, darwin/arm64, 10 logical CPUs, 7 measured runs after one warm-up run, single thread. Times are wall-clock and for reporting only. The search is bounded by node counts, so its results do not depend on the machine. Default limits were used everywhere (per run 3000 nodes, global 30000, 8 to 10 runs); no limit was changed to improve a number.

Workloads: **realistic**, **tight** (narrow windows, half the deadlines within three days), **adversarial** (four 60 to 120 minute meetings a day, tight deadlines, mostly non-splittable), **reorganize** (realistic, with existing blocks for every other task from a generated Keep arrangement) and **overloaded** (adversarial with 1.5x durations).

Columns are medians in ms. prepare = `buildContext`, max-flow = `analyzeFeasibility`, generation = `generateCandidates` (search and candidate building), dedupe = canonical deduplication, score + rank = metrics, normalization, ranking and diversity selection. "pool" is the raw candidates of the search; "unique" is after canonical deduplication; "returned" is the final alternatives (at most 5) and "tier" says whether they are complete or partial.

| workload | tasks | prepare | max-flow | generation | dedupe | score + rank | total median | total p95 | total max | nodes | pool complete/partial | unique | returned | tier | run limit hit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| realistic | 4 | 1.72 | 0.15 | 10.9 | 0.69 | 2.21 | 15.6 | 22.8 | 22.8 | 376 | 174/0 | 174 | 5 | complete | 0/8 |
| tight | 4 | 1.01 | 0.05 | 7.62 | 0.73 | 2.13 | 11.6 | 12.0 | 12.0 | 350 | 194/0 | 194 | 5 | complete | 0/8 |
| adversarial | 4 | 1.31 | 0.06 | 6.30 | 0.14 | 0.55 | 8.32 | 35.7 | 35.7 | 212 | 0/42 | 42 | 5 | partial | 0/8 |
| reorganize | 4 | 1.71 | 0.08 | 13.1 | 0.87 | 2.76 | 18.7 | 19.1 | 19.1 | 470 | 192/0 | 192 | 5 | complete | 0/10 |
| overloaded | 4 | 1.33 | 0.05 | 12.1 | 0.50 | 0.79 | 14.8 | 15.6 | 15.6 | 386 | 47/33 | 80 | 5 | complete | 0/8 |
| realistic | 10 | 2.43 | 0.13 | 61.7 | 1.50 | 4.77 | 71.8 | 72.2 | 72.2 | 3688 | 199/0 | 199 | 5 | complete | 0/8 |
| tight | 10 | 1.88 | 0.09 | 49.3 | 1.90 | 4.64 | 57.9 | 58.5 | 58.5 | 3826 | 200/50 | 250 | 5 | complete | 0/8 |
| adversarial | 10 | 2.03 | 0.12 | 52.9 | 1.29 | 3.39 | 60.2 | 60.9 | 60.9 | 3151 | 0/189 | 189 | 1 | partial | 0/8 |
| reorganize | 10 | 2.54 | 0.14 | 88.3 | 2.22 | 6.62 | 99.4 | 100.7 | 100.7 | 5273 | 227/0 | 227 | 5 | complete | 0/10 |
| overloaded | 10 | 2.07 | 0.13 | 58.7 | 1.13 | 2.58 | 64.8 | 65.6 | 65.6 | 2051 | 0/128 | 128 | 3 | partial | 0/8 |
| realistic | 20 | 5.79 | 0.28 | 42.1 | 2.47 | 8.17 | 58.4 | 71.6 | 71.6 | 2185 | 200/0 | 200 | 5 | complete | 0/8 |
| tight | 20 | 4.87 | 0.22 | 52.8 | 2.70 | 8.65 | 69.3 | 76.0 | 76.0 | 3641 | 0/200 | 200 | 5 | partial | 0/8 |
| adversarial | 20 | 3.49 | 0.19 | 42.6 | 2.36 | 6.77 | 55.6 | 56.0 | 56.0 | 2507 | 0/200 | 200 | 5 | partial | 0/8 |
| reorganize | 20 | 5.89 | 0.30 | 55.2 | 3.37 | 11.7 | 76.6 | 78.1 | 78.1 | 3090 | 232/0 | 232 | 5 | complete | 0/10 |
| overloaded | 20 | 4.09 | 0.16 | 42.5 | 2.29 | 6.35 | 55.5 | 55.7 | 55.7 | 2564 | 0/199 | 199 | 5 | partial | 0/8 |
| realistic | 40 | 10.4 | 0.69 | 219.0 | 5.57 | 15.9 | 251.9 | 280.7 | 280.7 | 9772 | 200/25 | 225 | 5 | complete | 0/8 |
| tight | 40 | 11.5 | 0.62 | 381.8 | 5.96 | 0.65 | 400.9 | 433.1 | 433.1 | 15441 | 3/200 | 203 | 3 | complete | 0/8 |
| adversarial | 40 | 8.54 | 0.45 | 178.1 | 4.36 | 13.1 | 205.2 | 212.4 | 212.4 | 8358 | 0/200 | 200 | 5 | partial | 0/8 |
| reorganize | 40 | 10.2 | 0.57 | 253.6 | 7.14 | 22.3 | 294.2 | 295.8 | 295.8 | 12340 | 226/0 | 226 | 5 | complete | 0/10 |
| overloaded | 40 | 10.4 | 0.48 | 209.5 | 5.10 | 14.4 | 239.8 | 258.6 | 258.6 | 7058 | 0/200 | 200 | 5 | partial | 0/8 |
| realistic | 60 | 19.5 | 1.12 | 524.0 | 7.66 | 18.7 | 570.6 | 573.9 | 573.9 | 21727 | 153/56 | 209 | 5 | complete | 2/8 |
| tight | 60 | 19.8 | 0.97 | 664.6 | 6.72 | 21.3 | 713.3 | 943.0 | 943.0 | 21939 | 0/200 | 200 | 5 | partial | 1/8 |
| adversarial | 60 | 13.2 | 0.73 | 361.9 | 6.29 | 18.5 | 418.0 | 460.6 | 460.6 | 11641 | 0/200 | 200 | 5 | partial | 0/8 |
| reorganize | 60 | 19.5 | 0.95 | 610.5 | 10.1 | 28.0 | 669.0 | 792.0 | 792.0 | 26935 | 185/33 | 218 | 5 | complete | 1/10 |
| overloaded | 60 | 20.6 | 0.82 | 497.7 | 7.59 | 19.6 | 546.6 | 548.9 | 548.9 | 12692 | 0/200 | 200 | 2 | partial | 0/8 |

## Cost of scoring, deduplication and ranking

Dedupe takes 0.1 to 10 ms and score + rank 0.5 to 28 ms, which is 4 to 6 percent of the total at 40 and 60 tasks and 20 to 30 percent at 4 tasks (where everything takes under 20 ms). The pool is capped by the per-run leaf cap (at most 25 complete and 25 partial per run), so this cost grows slowly with the number of tasks. "tight, 40 tasks" scores in 0.6 ms because only 3 complete candidates exist and partial ones are not scored once a complete one is accepted.

## Impact of whole-minute session lengths (ADR-073)

Same workloads and limits, before (step 3 results) and after:

| workload | tasks | generation before | generation after | change | total before | total after | pool complete before | pool complete after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| realistic | 4 | 10.2 | 10.9 | +7% | 12.0 | 15.6 | 176 | 174 |
| tight | 4 | 6.18 | 7.62 | +23% | 7.34 | 11.6 | 182 | 194 |
| adversarial | 4 | 4.78 | 6.30 | +32% | 6.11 | 8.32 | 0 | 0 |
| reorganize | 4 | 10.9 | 13.1 | +20% | 12.7 | 18.7 | 190 | 192 |
| overloaded | 4 | 6.68 | 12.1 | +81% | 8.05 | 14.8 | 17 | 47 |
| realistic | 10 | 50.8 | 61.7 | +21% | 53.5 | 71.8 | 196 | 199 |
| tight | 10 | 41.2 | 49.3 | +20% | 43.2 | 57.9 | 198 | 200 |
| adversarial | 10 | 40.1 | 52.9 | +32% | 42.3 | 60.2 | 0 | 0 |
| reorganize | 10 | 72.4 | 88.3 | +22% | 75.1 | 99.4 | 221 | 227 |
| overloaded | 10 | 40.2 | 58.7 | +46% | 42.5 | 64.8 | 0 | 0 |
| realistic | 20 | 36.4 | 42.1 | +16% | 42.7 | 58.4 | 198 | 200 |
| tight | 20 | 46.1 | 52.8 | +15% | 51.0 | 69.3 | 0 | 0 |
| adversarial | 20 | 33.7 | 42.6 | +26% | 37.4 | 55.6 | 0 | 0 |
| reorganize | 20 | 49.0 | 55.2 | +13% | 55.4 | 76.6 | 231 | 232 |
| overloaded | 20 | 35.4 | 42.5 | +20% | 39.6 | 55.5 | 0 | 0 |
| realistic | 40 | 196.0 | 219.0 | +12% | 206.9 | 251.9 | 198 | 200 |
| tight | 40 | 319.1 | 381.8 | +20% | 331.5 | 400.9 | 1 | 3 |
| adversarial | 40 | 149.5 | 178.1 | +19% | 158.4 | 205.2 | 0 | 0 |
| reorganize | 40 | 223.0 | 253.6 | +14% | 234.1 | 294.2 | 224 | 226 |
| overloaded | 40 | 173.5 | 209.5 | +21% | 184.8 | 239.8 | 0 | 0 |
| realistic | 60 | 506.8 | 524.0 | +3% | 528.6 | 570.6 | 130 | 153 |
| tight | 60 | 580.9 | 664.6 | +14% | 601.9 | 713.3 | 0 | 0 |
| adversarial | 60 | 292.3 | 361.9 | +24% | 306.5 | 418.0 | 0 | 0 |
| reorganize | 60 | 474.9 | 610.5 | +29% | 496.2 | 669.0 | 166 | 185 |
| overloaded | 60 | 425.5 | 497.7 | +17% | 447.0 | 546.6 | 0 | 0 |

- Generation time rises by 3 to 81 percent, typically 15 to 25 percent (single-run noise between two runs of this suite is a few percent). More session distributions are tried per task within the same caps (distributions per task, placements per task and node limits are unchanged). The largest rises are on the 4 and 10 task overloaded workloads (+81 percent and +46 percent, about 5 and 19 ms). I did not isolate the cause.
- More complete candidates are found where windows are tight. Examples: tight with 40 tasks goes from 1 to 3 complete candidates, overloaded with 4 tasks from 17 to 47, realistic with 60 tasks from 130 to 153 and reorganize with 60 tasks from 166 to 185. The reorganize workload itself changed slightly (it starts from a generated Keep arrangement, which changed), so its rows compare similar rather than identical inputs.
- No workload lost its complete candidates. Per-run node limits were reached in realistic 60 (2 of 8 runs, was 3), tight 60 (1 of 8, same) and reorganize 60 (1 of 10, was 0). The "total before" column is the step 3 total, which had no scoring or ranking stage, so the totals also include the pipeline cost above.

## Reading the results

- Where the analysis proves infeasibility (adversarial and overloaded at 10 or more tasks, tight at 20 and 60 tasks), no complete candidate exists and the partial alternatives carry the unscheduled work.
- Tight with 40 tasks is `unknown`: the search found three complete candidates, and a search that finds fewer than it could is never proof of anything.
- Cost is dominated by interval subtraction and placement ranking per node, not by max-flow (about 1 ms).

## Main thread and Web Worker

The 40-task results (about 0.2 to 0.4 s) and 60-task results (0.55 to 0.75 s, p95 up to 0.75 s) exceed a 100 ms responsiveness budget, and slower devices will be slower. Decision (ADR-074): schedule generation runs in a Web Worker for every request, not only large ones. The engine takes and returns plain data and uses no browser APIs, so it moves unchanged. The worker is not implemented yet.


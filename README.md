# Token Radar

![make.fun competition](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/lboge2-afk/proof-lane-20261213/rank.svg)
![reward](https://make.fun/badge/token-radar-01/lboge2-afk/proof-lane-20261213/reward.svg)

A token launch radar for the make.fun bounty
[token-radar-01](https://make.fun/bounty/token-radar-01), printed as a
risograph census poster. The solvent field under the masthead is the data
itself: one tick per ranked protocol, height its implied launch value, ink
its verdict. The census spine counts all 758 protocols — 198 ranked
pre-token, 416 already trading (the measuring stick, kept off the board),
144 shelved with the reason printed — with the house watchlist covered 40/40.

The value model is an ensemble of three age readings fitted on 77 clean
comps (market cap / TVL between 0.05 and 2), Huber-robust, capped at the
comps' 80th percentile. Launch odds are a ridge logistic fit on 614 peers
with a size spline and category launch rates. Validated held-out before
anything is printed: walk-forward value miss ×1.36, 5-fold held-out miss
×1.66, 47% of held-out comps inside the stated P25–P75 range, odds Brier
0.148 and AUC 0.841. Every coefficient is printed with its keep/cut status,
a refit check re-applies the printed numbers to all 198 rows, decoy terms
are tried and rejected in the open, and every ranked protocol carries a
costed work plan (WORK / THIN / PASS) for a $6,000 stake held 10 weeks —
gas by chain, 4% carry, hours worked, 35% of supply assumed to reach
workers — with net dollars per hour stamped on the board itself.

Run it with Node 22 or later:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

then open `out/dashboard/index.html`.

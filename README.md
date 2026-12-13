# Token Radar — 198 pre-token protocols priced, all 758 accounted, WF miss ×1.36, odds Brier 0.148 / AUC 0.841

![make.fun competition](https://make.fun/badge/token-radar-01.svg)
![rank](https://make.fun/badge/token-radar-01/lboge2-afk/proof-lane-20261213/rank.svg)
![reward](https://make.fun/badge/token-radar-01/lboge2-afk/proof-lane-20261213/reward.svg)

A token launch radar for the make.fun bounty
[token-radar-01](https://make.fun/bounty/token-radar-01). The dashboard
accounts for all 758 protocols in the sealed snapshot — 198 ranked
pre-token, 416 already trading (comparables only, kept off the board),
144 set aside with the reason printed — with the house watchlist covered
40/40.

The cover maps the field before it ranks it: a category mosaic sized by
ranked count (click a tile to filter), the chain spread, a
size-against-priced-value scatter of all 198 ranked protocols, a
"where the miss lives" diagnostics panel, a "big names, kept off the
board" panel naming the largest protocols deliberately left unranked and
why, and a wage calculator with stake and farmer-share sliders that
reprices target, net and dollars per hour live. The board shows 11 rows
unfiltered and 19 rows in the filtered FARM view, with working verdict,
watchlist, category, chain, search and sort filters plus CSV/JSON export.
The detail view opens one protocol's full file: three age readings term
by term, the launch-odds logit term by term, priced neighbours, a
stake-by-share sensitivity table, odds calibration, category launch
rates and a five-step farm plan.

The value model is an ensemble of three age readings fitted on 77 clean
comps (market cap / TVL between 0.05 and 2), Huber-robust, capped at the
comps' 80th percentile. Launch odds are a ridge logistic fit on 614 peers
with a size spline and category launch rates. Validated held-out before
anything is printed: walk-forward value miss ×1.36, 5-fold held-out miss
×1.66 with every fold printed, 47% of held-out comps inside the stated
P25–P75 range (68% inside P10–P90), odds Brier 0.148 against 0.218 for
guessing the base rate, AUC 0.841. Misses are broken down by size, age
and category — including the weakest shelf, printed as measured. Every
coefficient is printed with its keep/cut status and the held-out damage
of removing it, a refit check re-applies the printed numbers to all 198
rows, decoy terms are tried and rejected in the open with their numbers,
and every ranked protocol carries a costed farm plan (FARM / THIN /
PASS) for a $6,000 stake held 10 weeks — gas by chain, 4% carry, hours
farmed, 35% of supply assumed to reach farmers — with net dollars per
hour printed on the board itself.

Run it with Node 22 or later:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

then open `out/dashboard/index.html`.

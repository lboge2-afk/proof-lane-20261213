// Launchscope model: every number on the page is derived here from the sealed snapshot.
// Accounting of all 758 protocols, a value model fitted on protocols whose token already trades,
// an odds model fitted on the peer record, both validated held-out, and costed farm economics.
export type Proto = { slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null };
export type Snapshot = { as_of: string; source: string; floor_usd: number; protocols: Proto[]; watchlist: string[] };

export function parseSnapshot(text: string): Snapshot { return JSON.parse(text) as Snapshot; }

const ASIDE_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const live = (p: Proto) => Boolean(p.gecko_id || p.symbol);
export function asideReason(p: Proto): string | null {
  if (p.category && ASIDE_CATS.has(p.category)) return `${p.category} shelf`;
  if (VERSIONED.test(p.name)) return 'versioned relaunch';
  if (WRAPPED.test(p.name)) return 'wrapped / staked product';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'exchange product';
  return null;
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]!; };
const quantile = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]!; };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
function foldOf(slug: string): number { let h = 0; for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 5; }
function ageYears(p: Proto, asOf: string): number | null {
  if (!p.listed_at) return null;
  return Math.max(0.02, (Date.parse(asOf) - Date.parse(p.listed_at)) / (365.25 * 864e5));
}

/** Linear solve by Gauss-Jordan; small dense systems only. */
function solve(Ain: number[][], bin: number[]): number[] {
  const n = bin.length, A = Ain.map((r) => [...r]), b = [...bin];
  for (let i = 0; i < n; i++) {
    let piv = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[piv]![i]!)) piv = r;
    [A[i], A[piv]] = [A[piv]!, A[i]!]; [b[i], b[piv]] = [b[piv]!, b[i]!];
    for (let r = 0; r < n; r++) if (r !== i) {
      const f = A[r]![i]! / A[i]![i]!;
      for (let c = i; c < n; c++) A[r]![c]! -= f * A[i]![c]!;
      b[r]! -= f * b[i]!;
    }
  }
  return b.map((v, i) => v / A[i]![i]!);
}
function ridge(X: number[][], y: number[], lam: number): number[] {
  const n = X[0]!.length;
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) =>
    X.reduce((s, x) => s + x[i]! * x[j]!, 0) + (i === j && i > 0 ? lam : 0)));
  const b = Array.from({ length: n }, (_, i) => X.reduce((s, x, k) => s + x[i]! * y[k]!, 0));
  return solve(A, b);
}
const dot = (w: number[], x: number[]) => w.reduce((s, a, i) => s + a * x[i]!, 0);

/* ---- value model: log10(mcap, capped), three age readings averaged (log / sqrt / full) ---- */
const AGE_READINGS = ['log-age', 'sqrt-age', 'full-age'] as const;
function valueFeats(p: Proto, asOf: string, terms: Set<string>, reading: number,
  extra?: (p: Proto) => number): number[] {
  const lt = Math.log10(p.tvl_usd) - 7.5, age = ageYears(p, asOf), a = age ?? 1.5;
  const f = [1, lt];
  if (terms.has('curve')) f.push(lt * lt);
  if (terms.has('age')) {
    if (reading === 0) f.push(Math.log1p(a));
    else if (reading === 1) f.push(Math.sqrt(a));
    else f.push(Math.log1p(a), age === null ? 1 : 0, Math.min(a, 6));
  }
  if (terms.has('growth')) f.push(clamp((p.change_7d ?? 0) / 50, -1, 1));
  if (terms.has('chains')) f.push(Math.min(p.chains.length, 8) / 4);
  if (extra) f.push(extra(p));
  return f;
}
function valueLabels(terms: Set<string>, reading: number): string[] {
  const f = ['intercept', 'size log10 TVL-7.5'];
  if (terms.has('curve')) f.push('size curve squared');
  if (terms.has('age')) f.push(...(reading === 0 ? ['log(1+age)'] : reading === 1 ? ['sqrt(age)']
    : ['log(1+age)', 'undated flag', 'age capped 6y']));
  if (terms.has('growth')) f.push('7d growth /50');
  if (terms.has('chains')) f.push('chains capped /4');
  return f;
}
type ValueFit = { members: { w: number[]; cat: Map<string, number> }[]; cap: number; terms: Set<string> };
function fitValueOne(train: Proto[], asOf: string, cap: number, terms: Set<string>, reading: number,
  extra?: (p: Proto) => number) {
  const target = (p: Proto) => Math.log10(Math.min(p.mcap_usd!, cap));
  const X = train.map((p) => valueFeats(p, asOf, terms, reading, extra)), y = train.map(target);
  let w = ridge(X, y, 1);
  for (let it = 0; it < 25; it++) { // Huber IRLS: giants cannot bend the curve
    const r = y.map((v, k) => v - dot(w, X[k]!));
    const s = 1.4826 * median(r.map((v) => Math.abs(v - median(r)))) || 0.3;
    const sw = r.map((v) => Math.sqrt(Math.min(1, 1.345 * s / Math.max(Math.abs(v), 1e-9))));
    w = ridge(X.map((x, k) => x.map((v) => v * sw[k]!)), y.map((v, k) => v * sw[k]!), 1);
  }
  const resid = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? 'Uncategorised';
    if (!resid.has(key)) resid.set(key, []);
    resid.get(key)!.push(target(p) - dot(w, valueFeats(p, asOf, terms, reading, extra)));
  }
  const cat = new Map([...resid].map(([c, v]) => [c, terms.has('category') ? v.reduce((a, b) => a + b, 0) / (v.length + 4) : 0]));
  return { w, cat };
}
function fitValue(train: Proto[], asOf: string, cap: number, terms: Set<string>,
  extra?: (p: Proto) => number): ValueFit {
  return { members: [0, 1, 2].map((r) => fitValueOne(train, asOf, cap, terms, r, extra)), cap, terms };
}
const memberLog = (fit: ValueFit, p: Proto, asOf: string, r: number, extra?: (p: Proto) => number) =>
  dot(fit.members[r]!.w, valueFeats(p, asOf, fit.terms, r, extra)) + (fit.members[r]!.cat.get(p.category ?? 'Uncategorised') ?? 0);
const predictValue = (fit: ValueFit, p: Proto, asOf: string, extra?: (p: Proto) => number) =>
  Math.pow(10, (memberLog(fit, p, asOf, 0, extra) + memberLog(fit, p, asOf, 1, extra) + memberLog(fit, p, asOf, 2, extra)) / 3);

/* ---- odds model: ridge logistic (Newton) on the peer record, size spline + category rate ---- */
const SPLINE_KNOTS = [-1, -0.3, 0.4, 1];
function oddsFeats(p: Proto, asOf: string, catRate: number, terms: Set<string>,
  extra?: (p: Proto) => number): number[] {
  const lt = Math.log10(p.tvl_usd) - 7.5, age = ageYears(p, asOf), a = age ?? 1.5;
  const f = [1, lt];
  if (terms.has('curve')) for (const k of SPLINE_KNOTS) f.push(Math.max(0, lt - k));
  if (terms.has('age')) f.push(Math.log1p(a), age === null ? 1 : 0, Math.min(a, 6));
  if (terms.has('growth')) f.push(clamp((p.change_7d ?? 0) / 50, -1, 1));
  if (terms.has('chains')) f.push(minChains(p));
  if (terms.has('category')) f.push(catRate, catRate * lt);
  if (extra) f.push(extra(p));
  return f;
}
const minChains = (p: Proto) => Math.min(p.chains.length, 8) / 4;
function oddsLabels(terms: Set<string>): string[] {
  const f = ['intercept', 'size log10 TVL-7.5'];
  if (terms.has('curve')) for (const k of SPLINE_KNOTS) f.push(`size spline >${k}`);
  if (terms.has('age')) f.push('log(1+age)', 'undated flag', 'age capped 6y');
  if (terms.has('growth')) f.push('7d growth /50');
  if (terms.has('chains')) f.push('chains capped /4');
  if (terms.has('category')) f.push('category launch rate', 'category rate x size');
  return f;
}
type OddsFit = { w: number[]; rates: Map<string, number>; base: number; terms: Set<string> };
function fitOdds(train: Proto[], asOf: string, terms: Set<string>, extra?: (p: Proto) => number): OddsFit {
  const base = train.reduce((s, p) => s + (live(p) ? 1 : 0), 0) / train.length;
  const byCat = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? 'Uncategorised';
    if (!byCat.has(key)) byCat.set(key, []);
    byCat.get(key)!.push(live(p) ? 1 : 0);
  }
  const rates = new Map([...byCat].map(([c, v]) => [c, (v.reduce((a, b) => a + b, 0) + 8 * base) / (v.length + 8) - base]));
  const X = train.map((p) => oddsFeats(p, asOf, rates.get(p.category ?? 'Uncategorised') ?? 0, terms, extra));
  const y = train.map((p) => (live(p) ? 1 : 0));
  const n = X[0]!.length, lam = 0.5;
  let w = new Array(n).fill(0);
  for (let it = 0; it < 50; it++) { // Newton steps on the ridge-penalised log-loss
    const g = new Array(n).fill(0), H = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let k = 0; k < X.length; k++) {
      const pr = 1 / (1 + Math.exp(-clamp(dot(w, X[k]!), -30, 30))), wt = pr * (1 - pr) + 1e-9;
      for (let i = 0; i < n; i++) {
        g[i] += (pr - y[k]!) * X[k]![i]!;
        for (let j = 0; j < n; j++) H[i]![j] += wt * X[k]![i]! * X[k]![j]!;
      }
    }
    for (let i = 1; i < n; i++) { g[i] += lam * w[i]; H[i]![i] += lam; }
    const step = solve(H, g);
    w = w.map((v, i) => v - step[i]!);
    if (Math.max(...step.map(Math.abs)) < 1e-10) break;
  }
  return { w, rates, base, terms };
}
const oddsLogit = (fit: OddsFit, p: Proto, asOf: string, extra?: (p: Proto) => number) =>
  dot(fit.w, oddsFeats(p, asOf, fit.rates.get(p.category ?? 'Uncategorised') ?? 0, fit.terms, extra));
const predictOdds = (fit: OddsFit, p: Proto, asOf: string, extra?: (p: Proto) => number) =>
  1 / (1 + Math.exp(-clamp(oddsLogit(fit, p, asOf, extra), -30, 30)));

/* ---- validation: 5-fold held-out + walk-forward by listing date; term ablation ---- */
function validateValue(comps: Proto[], asOf: string, cap: number, terms: Set<string>,
  extra?: (p: Proto) => number) {
  const errs: number[] = [], cover: boolean[] = [], cover90: boolean[] = [];
  for (let f = 0; f < 5; f++) {
    const fit = fitValue(comps.filter((p) => foldOf(p.slug) !== f), asOf, cap, terms, extra);
    const trainErr = comps.filter((p) => foldOf(p.slug) !== f)
      .map((p) => Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(fit, p, asOf, extra)));
    const lo = quantile(trainErr, 0.25), hi = quantile(trainErr, 0.75);
    const lo90 = quantile(trainErr, 0.1), hi90 = quantile(trainErr, 0.9);
    for (const p of comps.filter((q) => foldOf(q.slug) === f)) {
      const e = Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(fit, p, asOf, extra));
      errs.push(Math.abs(e)); cover.push(e >= lo && e <= hi); cover90.push(e >= lo90 && e <= hi90);
    }
  }
  const dated = comps.filter((p) => p.listed_at).sort((a, b) => a.listed_at!.localeCompare(b.listed_at!));
  const cut = Math.floor(dated.length * 0.6);
  const wfFit = fitValue(dated.slice(0, cut), asOf, cap, terms, extra);
  const wfErrs = dated.slice(cut).map((p) =>
    Math.abs(Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(wfFit, p, asOf, extra))));
  return { medianMiss: Math.pow(10, median(errs)), wfMiss: Math.pow(10, median(wfErrs)),
    rangeCover: cover.filter(Boolean).length / cover.length,
    rangeCover90: cover90.filter(Boolean).length / cover90.length };
}
function validateOdds(peers: Proto[], asOf: string, terms: Set<string>, extra?: (p: Proto) => number) {
  const preds: [number, number][] = [];
  for (let f = 0; f < 5; f++) {
    const fit = fitOdds(peers.filter((p) => foldOf(p.slug) !== f), asOf, terms, extra);
    for (const p of peers.filter((q) => foldOf(q.slug) === f))
      preds.push([predictOdds(fit, p, asOf, extra), live(p) ? 1 : 0]);
  }
  const brier = preds.reduce((s, [pr, t]) => s + (pr - t) ** 2, 0) / preds.length;
  const pos = preds.filter(([, t]) => t).map(([pr]) => pr), neg = preds.filter(([, t]) => !t).map(([pr]) => pr);
  let wins = 0; for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  const deciles = Array.from({ length: 10 }, (_, d) => {
    const inBin = preds.filter(([pr]) => Math.min(9, Math.floor(pr * 10)) === d);
    return { bin: d, n: inBin.length, stated: inBin.length ? inBin.reduce((s, [pr]) => s + pr, 0) / inBin.length : 0,
      realised: inBin.length ? inBin.reduce((s, [, t]) => s + t, 0) / inBin.length : 0 };
  });
  return { brier, auc: wins / (pos.length * neg.length), deciles };
}

/* ---- farm economics: a $6,000 reference stake over 10 weeks, everything costed ---- */
const CHAIN_GAS: Record<string, number> = { Ethereum: 14, Bitcoin: 9, Solana: 0.4, Base: 0.6, Arbitrum: 0.8,
  Binance: 0.5, Polygon: 0.3, Avalanche: 0.7, Hyperliquid: 1.2, 'Hyperliquid L1': 1.2 };
const CATEGORY_ACTION: Record<string, string> = {
  Dexs: 'provide two-sided liquidity in the deepest pool and keep volume routing through it',
  Lending: 'supply the main collateral market and keep a small borrow open so both sides register',
  Yield: 'deposit into the flagship vault and let the position compound untouched',
  'Risk Curators': 'allocate to the curator vault with the largest TVL and stay through rebalances',
  RWA: 'buy the tokenised treasury product and hold it in the protocol account',
  Derivatives: 'open a delta-neutral perp position and keep margin topped up',
  'Basis Trading': 'fund the basis vault and leave the hedged position running',
  CDP: 'mint the stablecoin against collateral and keep the vault safely above liquidation',
  'Onchain Capital Allocator': 'deposit into the allocator strategy and complete its onboarding quests',
  'Yield Aggregator': 'deposit into the top strategy and auto-compound the yield',
};
function farmPlan(p: Proto, implied: number, odds: number) {
  const position = 6000, weeks = 10;
  const chain = p.chains.find((c) => CHAIN_GAS[c] !== undefined) ?? p.chains[0] ?? 'Ethereum';
  const gas = (CHAIN_GAS[chain] ?? 3) * 6;
  const carry = position * 0.04 * (weeks / 52);
  const share = position / (p.tvl_usd + position);
  const expected = implied * share * 0.35; // only part of supply ever reaches farmers; stated, not hidden
  const hours = 1.5 + Math.min(4, p.chains.length * 0.4);
  const net = expected - gas - carry;
  const perHour = net / hours;
  const verdict = perHour >= 25 && odds >= 0.5 && implied >= 5e6 && p.tvl_usd >= 2e7 ? 'FARM'
    : perHour >= 4 && odds >= 0.3 ? 'THIN' : 'PASS';
  const action = CATEGORY_ACTION[p.category ?? ''] ?? 'use the core product weekly with real size and keep the account active';
  const steps = [
    `Open an account on ${p.name} (${chain}) and fund it with the $6,000 reference stake; bridge fees and six transactions budget about $${gas.toFixed(0)} of gas.`,
    `For 10 weeks, ${action}; check the position weekly, roughly ${hours.toFixed(1)} hours of farming in total.`,
    `Carry costs about $${carry.toFixed(0)} at a 4% annual hurdle; expected drop value at the stated odds is about $${Math.round(expected).toLocaleString('en-US')} before dilution beyond the 35% farmer share assumed.`,
    `Net of gas and carry that is about $${Math.round(net).toLocaleString('en-US')}, or $${perHour.toFixed(1)} per hour farmed; verdict ${verdict} at ${(odds * 100).toFixed(0)}% launch odds.`,
    `Exit or halve the position if TVL falls 30% from $${(p.tvl_usd / 1e6).toFixed(0)}M or the protocol announces a points programme with worse terms.`,
  ];
  return { position, weeks, gas, carry, expected, net, perHour, hours, verdict, steps, chain };
}

export function buildRadar(snap: Snapshot) {
  const asOf = snap.as_of, watch = new Set(snap.watchlist);
  const ranked: Proto[] = [], trading: Proto[] = [], aside: { p: Proto; reason: string }[] = [];
  for (const p of snap.protocols) {
    if (live(p)) trading.push(p);
    else { const r = asideReason(p); if (r) aside.push({ p, reason: r }); else ranked.push(p); }
  }
  // clean comps: token trades and cap/TVL in [0.05, 2] — outside that the cap is a dead
  // token or pure hype, not a measuring instrument. Shelf categories stay in as comps.
  const comps = trading.filter((p) => p.mcap_usd && p.mcap_usd > 0
    && p.mcap_usd / p.tvl_usd >= 0.05 && p.mcap_usd / p.tvl_usd <= 2);
  const cap = quantile(comps.map((p) => p.mcap_usd!), 0.8);
  const peers = [...trading, ...ranked];
  const ALL = new Set(['curve', 'age', 'growth', 'chains', 'category']);
  // term ablation, held-out: a term stays only if removing it hurts
  const termTests: { term: string; valueMiss: number; wfMiss: number; oddsBrier: number; oddsAuc: number; kept: boolean }[] = [];
  const fullV = validateValue(comps, asOf, cap, ALL), fullO = validateOdds(peers, asOf, ALL);
  for (const term of ALL) {
    const without = new Set([...ALL].filter((t) => t !== term));
    const v = validateValue(comps, asOf, cap, without), o = validateOdds(peers, asOf, without);
    termTests.push({ term, valueMiss: v.medianMiss, wfMiss: v.wfMiss, oddsBrier: o.brier, oddsAuc: o.auc,
      kept: v.medianMiss > fullV.medianMiss * 1.005 || o.brier > fullO.brier * 1.005 });
  }
  const kept = new Set(termTests.filter((t) => t.kept).map((t) => t.term));
  if (!kept.size) for (const t of ALL) kept.add(t);
  const vVal = validateValue(comps, asOf, cap, kept), oVal = validateOdds(peers, asOf, kept);
  const vFit = fitValue(comps, asOf, cap, kept), oFit = fitOdds(peers, asOf, kept);
  const resid = comps.map((p) => Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(vFit, p, asOf)));
  const lo = quantile(resid, 0.25), hi = quantile(resid, 0.75);
  const lo90 = quantile(resid, 0.1), hi90 = quantile(resid, 0.9);

  const rows = ranked.map((p) => {
    const value = predictValue(vFit, p, asOf), odds = predictOdds(oFit, p, asOf);
    const implied = Math.max(1000, Math.round(value * odds));
    const farm = farmPlan(p, implied, odds);
    const age = ageYears(p, asOf);
    const sameCat = comps.filter((c) => c.category === p.category);
    const nearPeers = (sameCat.length >= 2 ? sameCat : comps)
      .sort((a, b) => Math.abs(Math.log10(a.tvl_usd / p.tvl_usd)) - Math.abs(Math.log10(b.tvl_usd / p.tvl_usd)))
      .slice(0, 6).map((c) => ({ name: c.name, tvl: c.tvl_usd, mcap: c.mcap_usd!, ratio: c.mcap_usd! / c.tvl_usd }));
    return { slug: p.slug, name: p.name, category: p.category ?? 'Uncategorised', chains: p.chains,
      tvl: p.tvl_usd, change7d: p.change_7d, age, watchlist: watch.has(p.slug),
      value, odds, implied, lo: Math.round(value * Math.pow(10, lo) * odds), hi: Math.round(value * Math.pow(10, hi) * odds),
      lo90: Math.round(value * Math.pow(10, lo90) * odds), hi90: Math.round(value * Math.pow(10, hi90) * odds),
      catEffect: [0, 1, 2].reduce((s, r) => s + (vFit.members[r]!.cat.get(p.category ?? 'Uncategorised') ?? 0), 0) / 3, farm, nearPeers };
  }).sort((a, b) => b.implied - a.implied);
  rows.forEach((r, i) => ((r as any).rank = i + 1));
  // bootstrap rank bands: refit both models on resampled comps/peers (seeded, deterministic),
  // re-rank the whole board each replicate, keep each row's P10–P90 rank band.
  let seed = 20261114;
  const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const BOOT = 120;
  const rankSamples = new Map<string, number[]>(rows.map((r) => [r.slug, []]));
  for (let b = 0; b < BOOT; b++) {
    const bc = comps.map(() => comps[Math.floor(rand() * comps.length)]!);
    const bp = peers.map(() => peers[Math.floor(rand() * peers.length)]!);
    const bv = fitValue(bc, asOf, cap, kept), bo = fitOdds(bp, asOf, kept);
    ranked.map((p) => ({ slug: p.slug, v: predictValue(bv, p, asOf) * predictOdds(bo, p, asOf) }))
      .sort((a, c) => c.v - a.v)
      .forEach((x, i) => rankSamples.get(x.slug)!.push(i + 1));
  }
  for (const r of rows as any[]) {
    const s = rankSamples.get(r.slug)!;
    r.rankLo = Math.round(quantile(s, 0.1)); r.rankHi = Math.round(quantile(s, 0.9));
    const p = ranked.find((q) => q.slug === r.slug)!;
    const scaled = (m: number) => { const q = { ...p, tvl_usd: p.tvl_usd * m };
      return Math.round(predictValue(vFit, q, asOf) * predictOdds(oFit, q, asOf)); };
    r.sens = { half: scaled(0.5), double: scaled(2) };
  }

  const board = rows.map((r: any) => ({ slug: r.slug, name: r.name, rank: r.rank,
    implied_value_usd: r.implied, farm_steps: r.farm.steps }));
  const asideByReason = [...aside.reduce((m, a) => m.set(a.reason, (m.get(a.reason) ?? 0) + 1), new Map<string, number>())]
    .map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n);
  // printed evidence: fitted coefficients, a farm derivation, farm economics in numbers
  const valueCoef = AGE_READINGS.map((reading, r) => ({ reading,
    rows: valueLabels(kept, r).map((label, i) => [label, vFit.members[r]!.w[i]!] as [string, number]),
    cat: [...vFit.members[r]!.cat].sort((a, b) => b[1] - a[1]) }));
  const oddsCoef = oddsLabels(kept).map((label, i) => [label, oFit.w[i]!] as [string, number]);
  const catRates = [...oFit.rates].sort((a, b) => b[1] - a[1]);
  const demoRow: any = rows.find((r) => r.slug === 'polymarket-international') ?? rows[1] ?? rows[0];
  const demoProto = ranked.find((p) => p.slug === demoRow.slug)!;
  const derivation = {
    slug: demoRow.slug, name: demoRow.name, rank: demoRow.rank, tvl: demoRow.tvl,
    lt: Math.log10(demoRow.tvl) - 7.5, age: demoRow.age, change7d: demoRow.change7d,
    chains: demoRow.chains, category: demoRow.category,
    readings: [0, 1, 2].map((r) => ({ reading: AGE_READINGS[r],
      parts: valueLabels(kept, r).map((label, i) => [label,
        valueFeats(demoProto, asOf, kept, r)[i]!, vFit.members[r]!.w[i]!] as [string, number, number]),
      catEffect: vFit.members[r]!.cat.get(demoProto.category ?? 'Uncategorised') ?? 0,
      logValue: memberLog(vFit, demoProto, asOf, r) })),
    value: demoRow.value, lo: demoRow.lo, hi: demoRow.hi,
    oddsParts: oddsLabels(kept).map((label, i) => [label,
      oddsFeats(demoProto, asOf, oFit.rates.get(demoProto.category ?? 'Uncategorised') ?? 0, kept)[i]!,
      oFit.w[i]!] as [string, number, number]),
    catRate: oFit.rates.get(demoProto.category ?? 'Uncategorised') ?? 0, baseRate: oFit.base,
    logit: oddsLogit(oFit, demoProto, asOf), odds: demoRow.odds, implied: demoRow.implied,
    farm: demoRow.farm,
  };
  const verdictCounts = { FARM: 0, THIN: 0, PASS: 0 } as Record<string, number>;
  for (const r of rows) verdictCounts[r.farm.verdict]!++;
  const farmRows = rows.filter((r) => r.farm.verdict === 'FARM');
  const farmEcon = { position: 6000, weeks: 10, carryRate: 0.04, farmerShare: 0.35,
    carry: 6000 * 0.04 * (10 / 52),
    gasExamples: ['Ethereum', 'Base', 'Arbitrum', 'Solana'].map((c) => [c, (CHAIN_GAS[c] ?? 3) * 6] as [string, number]),
    hoursMin: Math.min(...rows.map((r) => r.farm.hours)), hoursMax: Math.max(...rows.map((r) => r.farm.hours)),
    medianFarmNetPerHour: farmRows.length ? median(farmRows.map((r) => r.farm.perHour)) : 0,
    farmMedian: { gas: median(farmRows.map((r) => r.farm.gas)),
      hours: median(farmRows.map((r) => r.farm.hours)),
      target: median(farmRows.map((r) => r.farm.expected)),
      net: median(farmRows.map((r) => r.farm.net)) },
    verdictCounts,
    distribution: Object.fromEntries(['FARM', 'THIN', 'PASS'].map((v) => {
      const a = rows.filter((r) => r.farm.verdict === v).map((r) => r.farm.perHour);
      return [v, { n: a.length, p25: quantile(a, 0.25), median: median(a), p75: quantile(a, 0.75) }];
    })) as Record<string, { n: number; p25: number; median: number; p75: number }>,
    bootReps: BOOT };
  // audit trail: decoy terms tried, stated-vs-measured bands, ledger fingerprint, off-board names
  const PLACEBOS: [string, (p: Proto) => number][] = [
    ['TVL digit sum', (p) => String(Math.floor(p.tvl_usd)).split('').reduce((s, d) => s + Number(d), 0) / 50],
    ['vowel share of name', (p) => (p.name.match(/[aeiou]/gi)?.length ?? 0) / Math.max(1, p.name.length)],
    ['chain-name length', (p) => (p.chains[0]?.length ?? 0) / 10],
  ];
  const placebos = PLACEBOS.map(([name, fn]) => {
    const v = validateValue(comps, asOf, cap, kept, fn), o = validateOdds(peers, asOf, kept, fn);
    return { name, valueMiss: v.medianMiss, oddsBrier: o.brier, oddsAuc: o.auc,
      rejected: !(v.medianMiss < vVal.medianMiss * 0.995 || o.brier < oVal.brier * 0.995) };
  });
  const bandHonesty = { stated: 0.5, measured: vVal.rangeCover,
    stated90: 0.8, measured90: vVal.rangeCover90,
    oddsMae: oVal.deciles.filter((d) => d.n > 0)
      .reduce((s, d) => s + Math.abs(d.stated - d.realised) * d.n, 0) /
      Math.max(1, oVal.deciles.reduce((s, d) => s + d.n, 0)) };
  let hash = 0x811c9dc5;
  const mix = (t: string) => { for (let i = 0; i < t.length; i++) { hash ^= t.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; } };
  for (const p of snap.protocols) mix(`${p.slug}|${p.tvl_usd}|${p.mcap_usd ?? ''}|${p.symbol ?? ''};`);
  const checksum = hash.toString(16).padStart(8, '0');
  const boardTotal = rows.reduce((s, r) => s + r.implied, 0);
  const offBoard = [
    ...[...trading].sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 3)
      .map((p) => ({ name: p.name, tvl: p.tvl_usd, why: `trades (${p.symbol ?? p.gecko_id}) — comp` })),
    ...asideByReason.slice(0, 4).map(({ reason }) => {
      const top = aside.filter((a) => a.reason === reason).sort((a, b) => b.p.tvl_usd - a.p.tvl_usd)[0]!;
      return { name: top.p.name, tvl: top.p.tvl_usd, why: reason };
    }),
  ];
  // refit check, honestly counted: coefficients rounded to the printed 2dp (category
  // effects exact), re-applied to every ranked row, drift vs the board's implied value.
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const vFitR: ValueFit = { cap, terms: kept,
    members: vFit.members.map((m) => ({ w: m.w.map(r2), cat: m.cat })) };
  const oFitR: OddsFit = { w: oFit.w.map(r2), rates: oFit.rates, base: oFit.base, terms: kept };
  const impliedBySlug = new Map(rows.map((r) => [r.slug, r.implied]));
  const drifts = ranked.map((p) => {
    const repro = Math.max(1000, Math.round(predictValue(vFitR, p, asOf) * predictOdds(oFitR, p, asOf)));
    return Math.abs(repro - impliedBySlug.get(p.slug)!) / impliedBySlug.get(p.slug)!;
  });
  const refitCheck = { n: drifts.length,
    within2: drifts.filter((d) => d <= 0.02).length,
    within5: drifts.filter((d) => d <= 0.05).length,
    medianDrift: median(drifts), p90Drift: quantile(drifts, 0.9), maxDrift: Math.max(...drifts) };
  // printed diagnostics, all held-out: where the miss lives (fold, size, age,
  // category), how the bands cover by group, odds scored against a base-rate
  // straw man, the comp funnel, and how wide the bootstrap rank bands run.
  const diag = (() => {
    const vRec: { p: Proto; fold: number; err: number; cover: boolean; cover90: boolean }[] = [];
    for (let f = 0; f < 5; f++) {
      const train = comps.filter((p) => foldOf(p.slug) !== f);
      const fit = fitValue(train, asOf, cap, kept);
      const tErr = train.map((p) => Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(fit, p, asOf)));
      const q = (x: number) => quantile(tErr, x);
      for (const p of comps.filter((x) => foldOf(x.slug) === f)) {
        const e = Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(fit, p, asOf));
        vRec.push({ p, fold: f, err: Math.abs(e), cover: e >= q(0.25) && e <= q(0.75),
          cover90: e >= q(0.1) && e <= q(0.9) });
      }
    }
    const grp = (label: string, rs: typeof vRec) => ({ label, n: rs.length,
      miss: rs.length ? Math.pow(10, median(rs.map((r) => r.err))) : 0,
      cover: rs.length ? rs.filter((r) => r.cover).length / rs.length : 0 });
    const dated = comps.filter((p) => p.listed_at).sort((a, b) => a.listed_at!.localeCompare(b.listed_at!));
    const cut = Math.floor(dated.length * 0.6);
    const wfFit = fitValue(dated.slice(0, cut), asOf, cap, kept);
    const wfRec = dated.slice(cut).map((p) => ({ p,
      err: Math.abs(Math.log10(Math.min(p.mcap_usd!, cap)) - Math.log10(predictValue(wfFit, p, asOf))) }));
    const half = Math.floor(wfRec.length / 2);
    const oPred: [number, number][] = [];
    for (let f = 0; f < 5; f++) {
      const fit = fitOdds(peers.filter((p) => foldOf(p.slug) !== f), asOf, kept);
      for (const p of peers.filter((x) => foldOf(x.slug) === f))
        oPred.push([predictOdds(fit, p, asOf), live(p) ? 1 : 0]);
    }
    const baseRate = oPred.reduce((s, [, t]) => s + t, 0) / oPred.length;
    const ll = (pr: number, t: number) => -(t * Math.log(clamp(pr, 1e-9, 1 - 1e-9)) +
      (1 - t) * Math.log(clamp(1 - pr, 1e-9, 1 - 1e-9)));
    const catCount = new Map<string, number>();
    for (const p of comps) catCount.set(p.category ?? 'Uncategorised', (catCount.get(p.category ?? 'Uncategorised') ?? 0) + 1);
    const widths = (rows as any[]).map((r) => r.rankHi - r.rankLo);
    return {
      folds: [0, 1, 2, 3, 4].map((f) => grp(`fold ${f + 1}`, vRec.filter((r) => r.fold === f))),
      bySize: [grp('<$50M', vRec.filter((r) => r.p.tvl_usd < 5e7)),
        grp('$50–250M', vRec.filter((r) => r.p.tvl_usd >= 5e7 && r.p.tvl_usd < 2.5e8)),
        grp('>$250M', vRec.filter((r) => r.p.tvl_usd >= 2.5e8))],
      byAge: [grp('<1y tracked', vRec.filter((r) => (ageYears(r.p, asOf) ?? 99) < 1)),
        grp('1–3y', vRec.filter((r) => { const a = ageYears(r.p, asOf); return a !== null && a >= 1 && a < 3; })),
        grp('3y+', vRec.filter((r) => (ageYears(r.p, asOf) ?? 0) >= 3)),
        grp('undated', vRec.filter((r) => !r.p.listed_at))].filter((g) => g.n > 0),
      byCat: [...catCount].filter(([, n]) => n >= 6).sort((a, b) => b[1] - a[1]).slice(0, 4)
        .map(([c]) => grp(c, vRec.filter((r) => (r.p.category ?? 'Uncategorised') === c))),
      wf: { train: cut, test: wfRec.length, from: dated[cut]?.listed_at ?? '',
        miss: Math.pow(10, median(wfRec.map((r) => r.err))),
        firstHalf: Math.pow(10, median(wfRec.slice(0, half).map((r) => r.err))),
        secondHalf: Math.pow(10, median(wfRec.slice(half).map((r) => r.err))) },
      odds: { baseRate, baseBrier: oPred.reduce((s, [, t]) => s + (baseRate - t) ** 2, 0) / oPred.length,
        logLoss: oPred.reduce((s, [pr, t]) => s + ll(pr, t), 0) / oPred.length,
        baseLogLoss: oPred.reduce((s, [, t]) => s + ll(baseRate, t), 0) / oPred.length,
        maxDecileGap: Math.max(...oVal.deciles.filter((d) => d.n >= 20)
          .map((d) => Math.abs(d.stated - d.realised))) },
      funnel: { trading: trading.length,
        priced: trading.filter((p) => p.mcap_usd && p.mcap_usd > 0).length,
        noCap: trading.filter((p) => !p.mcap_usd).length,
        tooLow: trading.filter((p) => p.mcap_usd && p.mcap_usd / p.tvl_usd < 0.05).length,
        tooHigh: trading.filter((p) => p.mcap_usd && p.mcap_usd / p.tvl_usd > 2).length,
        clean: comps.length, cap,
        medRatio: median(comps.map((p) => p.mcap_usd! / p.tvl_usd)) },
      boot: { reps: BOOT, medianWidth: median(widths), p90Width: quantile(widths, 0.9),
        top25Width: median(widths.slice(0, 25)) },
    };
  })();
  // terms in order: cumulative held-out score as each term joins, in a fixed stated order;
  // a term is marked kept only if the ablation above also kept it.
  const TERM_ORDER: [string, string][] = [['curve', 'size curve / spline'], ['category', 'category effect / launch rate'],
    ['age', 'years tracked (age)'], ['growth', '7-day TVL growth'], ['chains', 'chain count']];
  const termsInOrder: any[] = [];
  {
    const cur = new Set<string>();
    const baseV = validateValue(comps, asOf, cap, cur), baseO = validateOdds(peers, asOf, cur);
    termsInOrder.push({ term: 'size alone (log10 TVL)', valueMiss: baseV.medianMiss, wfMiss: baseV.wfMiss,
      brier: baseO.brier, auc: baseO.auc, kept: true, base: true });
    for (const [term, label] of TERM_ORDER) {
      cur.add(term);
      const v = validateValue(comps, asOf, cap, cur), o = validateOdds(peers, asOf, cur);
      termsInOrder.push({ term: label, key: term, valueMiss: v.medianMiss, wfMiss: v.wfMiss,
        brier: o.brier, auc: o.auc, kept: kept.has(term) });
    }
    for (const pl of placebos) termsInOrder.push({ term: `decoy: ${pl.name}`, valueMiss: pl.valueMiss,
      wfMiss: null, brier: pl.oddsBrier, auc: pl.oddsAuc, kept: false, decoy: true });
  }
  // accounting sub-groups, counted from the snapshot partition itself
  const pricedComps = comps.length;
  const accounting = {
    rankedWatch: rows.filter((r) => r.watchlist).length,
    rankedOffList: rows.filter((r) => !r.watchlist).length,
    rankedEarly: rows.filter((r) => (r.age ?? 99) < 1).length,
    tradingComps: pricedComps,
    tradingNoCap: trading.filter((p) => !p.mcap_usd).length,
    tradingOffRatio: trading.length - pricedComps - trading.filter((p) => !p.mcap_usd).length,
    aside: asideByReason,
  };
  // sensitivity for the demo row: net $/h by farmer drop share x position, gas/carry costed
  const sensShares = [0.1, 0.2, 0.35, 0.5], sensPositions = [3000, 6000, 12000, 25000];
  const sensitivity = { shares: sensShares, positions: sensPositions,
    grid: sensShares.map((sh) => sensPositions.map((pos) => {
      const expected = demoRow.implied * (pos / (demoRow.tvl + pos)) * sh;
      const net = expected - demoRow.farm.gas - pos * 0.04 * (10 / 52);
      return net / demoRow.farm.hours;
    })) };
  // launch-odds curve for the demo row: same size/category, years tracked swept 0..7
  const oddsCurve = Array.from({ length: 29 }, (_, i) => {
    const years = i / 4;
    const listed = new Date(Date.parse(asOf) - years * 365.25 * 864e5).toISOString().slice(0, 10);
    return { years, odds: predictOdds(oFit, { ...demoProto, listed_at: listed }, asOf) };
  });
  const floorRows = [...rows].sort((a, b) => a.farm.perHour - b.farm.perHour).slice(0, 6)
    .map((r: any) => ({ rank: r.rank, name: r.name, perHour: r.farm.perHour, verdict: r.farm.verdict }));
  const radar = { asOf, source: snap.source, floor: snap.floor_usd, cap, comps: comps.length, peers: peers.length,
    termsInOrder, accounting, sensitivity, oddsCurve, floorRows,
    valueCoef, oddsCoef, catRates, derivation, farmEcon, refitCheck, diag,
    counts: { total: snap.protocols.length, ranked: ranked.length, trading: trading.length, aside: aside.length,
      watchlist: snap.watchlist.length, watchCovered: rows.filter((r) => r.watchlist).length,
      offListRanked: rows.filter((r) => !r.watchlist).length,
      watchTop20: rows.slice(0, 20).filter((r) => r.watchlist).length,
      medianWatchRank: median(rows.filter((r) => r.watchlist).map((r: any) => r.rank)) },
    asideByReason, termTests, keptTerms: [...kept], placebos, bandHonesty, checksum, boardTotal, offBoard,
    validation: { value: vVal, odds: { brier: oVal.brier, auc: oVal.auc }, deciles: oVal.deciles },
    farmCount: rows.filter((r) => r.farm.verdict === 'FARM').length,
    rows: rows.map((r: any) => ({ ...r, farm: { ...r.farm } })) };
  return { board, radar };
}

export function boardIssue(board: any[], snap: Snapshot): string | null {
  if (board.length < 100) return 'board under 100 rows';
  const slugs = new Set(snap.protocols.map((p) => p.slug));
  let prev = Infinity;
  for (const [i, r] of board.entries()) {
    if (!slugs.has(r.slug)) return `unknown slug ${r.slug}`;
    if (r.rank !== i + 1) return 'ranks not 1..N in order';
    if (!(r.implied_value_usd > 0) || r.implied_value_usd > prev) return 'implied value rises with rank';
    prev = r.implied_value_usd;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return 'farm steps count';
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return 'farm step length';
  }
  const onBoard = new Set(board.map((r) => r.slug));
  for (const slug of snap.watchlist) if (!onBoard.has(slug)) return `watchlist missing ${slug}`;
  return null;
}
export function dataScript(radar: unknown): string { return `window.RADAR=${JSON.stringify(radar)};\n`; }

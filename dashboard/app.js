// Token Radar dashboard. Every figure comes from window.RADAR, written by
// main.ts from the same board as board.json.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M`
  : Math.abs(v) >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const sgn = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
let sortKey = 'rank', query = '', catFilter = 'all', verdictFilter = 'all';
let chainFilter = 'all', posFilter = 'all', watchOnly = false, stake = 6000;
const params = new URLSearchParams(location.search);
let view = params.get('view') || 'board';
let detailSlug = params.get('slug') || 'polymarket-international';
if (view === 'filtered') verdictFilter = 'FARM';
const farmOf = (r) => { const k = stake / r.farm.position, expected = r.farm.expected * k,
  carry = r.farm.carry * k, net = expected - r.farm.gas - carry;
  return { expected, gas: r.farm.gas, carry, hours: r.farm.hours, net, perHour: net / r.farm.hours }; };
const demo = () => R.rows.find((r) => r.slug === detailSlug) || R.rows[1];

function masthead(name) {
  const c = R.counts;
  return `<header class="mast"><h1>Token <span>Radar</span></h1>
    <div class="stand">Pre-token protocols ranked by what their launch would be worth — and what farming
    each one pays. Implied = value if it launches × launch odds, coefficients printed and refit below.</div>
    <div class="mast-meta"><b>${name}</b> · snapshot ${R.asOf} · DefiLlama, frozen<br>
    ${c.total} examined · board ${money(R.boardTotal)} · watchlist ${c.watchCovered}/${c.watchlist} · checksum ${R.checksum}</div></header>`;
}
function metrics() {
  const v = R.validation, c = R.counts, vc = R.farmEcon.verdictCounts;
  const m = (lab, val, note) => `<div class="metric"><small>${lab}</small><b>${val}</b><span>${note}</span></div>`;
  return `<div class="metrics">
    ${m('Walk-forward miss · median', `×${v.value.wfMiss.toFixed(2)}`, `held-out ×${v.value.medianMiss.toFixed(2)} · ${R.comps} clean comps`)}
    ${m('Range honesty', `${pct(R.bandHonesty.measured)} / ${pct(R.bandHonesty.measured90)}`,
      `stated ${pct(R.bandHonesty.stated)} / ${pct(R.bandHonesty.stated90)} · P25–P75, P10–P90`)}
    ${m('Token odds · Brier / AUC', `${v.odds.brier.toFixed(3)} / ${v.odds.auc.toFixed(3)}`,
      `${R.peers} peers held out · decile error ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts`)}
    ${m('Terms kept', `${R.keptTerms.length} / 5`, 'each removal re-measured held-out below')}
    ${m('Worth farming', `${vc.FARM} of ${c.ranked}`, `clear the $25/h wage gate at $6,000 / 10wk`)}
    ${m('Watchlist', `${c.watchCovered}/${c.watchlist}`, `${c.watchTop20}/20 of the top 20 · median ★ #${c.medianWatchRank}`)}
  </div>`;
}
function accounting() {
  const c = R.counts, a = R.accounting, T = c.total;
  const seg = (n, cls) => `<div class="${cls}" style="width:${(n / T * 100).toFixed(2)}%"></div>`;
  const cell = (lab, n) => `<div><span>${lab}</span><b>${n}</b></div>`;
  const asideCells = a.aside.map((x) => cell(`Set aside · ${esc(x.reason.replace(' shelf', ''))}`, x.n)).join('');
  const off = R.offBoard.slice(0,5).map((o) => `<b>${esc(o.name)}</b> ${money(o.tvl)} (${esc(o.why)})`).join(' · ');
  return `<div class="acct">
    <section class="panel"><h3>Protocol accounting — every protocol accounted for</h3>
      <b>${T} protocols = ${c.ranked} ranked + ${c.trading} live-token + ${c.aside} set aside</b>
      <div class="stack">${seg(c.ranked, 's-rank')}${seg(c.trading, 's-trade')}${seg(c.aside, 's-aside')}</div>
      <div class="acct-grid">
        ${cell('<i class="dot s-rank"></i>Ranked · watchlist ★', a.rankedWatch)}
        ${cell('Ranked · off-list', a.rankedOffList)}
        ${cell('Ranked · tracked < 1y', a.rankedEarly)}
        ${cell('<i class="dot s-trade"></i>Live token · priced comp', a.tradingComps)}
        ${cell('Live token · no usable cap', a.tradingNoCap)}
        ${cell('Live token · cap/TVL outside [0.05, 2]', a.tradingOffRatio)}
        ${asideCells}
      </div>

    </section>
    <section class="panel"><h3>Off the board, named</h3>
      <p class="offboard">${off}.</p>
      <p class="note">Ledger: ${T}/${T} accounted once · board total ${money(R.boardTotal)} ·
      watchlist ${c.watchCovered}/${c.watchlist} · ranks 1–${c.ranked}, implied never rises.</p>
    </section></div>
`;
}
function evidence() {
  const rows = R.termsInOrder;
  const valRows = rows.map((t) => `<tr><td>${esc(t.term)}</td><td>×${t.valueMiss.toFixed(2)}</td>
    <td>${t.wfMiss ? `×${t.wfMiss.toFixed(2)}` : '—'}</td>
    <td class="${t.kept ? 'kept' : 'out'}">${t.base ? 'base' : t.kept ? 'kept' : 'out'}</td></tr>`).join('');
  const oddsRows = rows.map((t) => `<tr><td>${esc(t.term)}</td><td>${t.brier.toFixed(3)}</td>
    <td>${t.auc.toFixed(3)}</td><td class="${t.kept ? 'kept' : 'out'}">${t.base ? 'base' : t.kept ? 'kept' : 'out'}</td></tr>`).join('');
  const b = R.bandHonesty;
  const coef = R.valueCoef.map((m) => `${m.reading} ` + m.rows.map(([, w]) => sgn(w)).join(' ')).join(' · ');
  const oddsCoef = R.oddsCoef.map(([, w]) => sgn(w)).join(' ');
  return `<div class="evidence">
    <section class="panel"><h3>Value model — terms in order, held-out</h3>
      <table><tr><th>Term, in order</th><th>Median miss</th><th>Walk-fwd</th><th></th></tr>${valRows}</table>
      <p class="note">Coefficients (intercept, size, curve, age…, growth, chains): ${coef}. Category effects shrunk. Printed 2dp coefficients refit ${R.refitCheck.within2}/${R.refitCheck.n} rows within ±2%.</p></section>
    <section class="panel"><h3>Token odds — terms in order, held-out</h3>
      <table><tr><th>Term, in order</th><th>Brier</th><th>AUC</th><th></th></tr>${oddsRows}</table>
      <p class="note">Logit coefficients in label order: ${oddsCoef}. Full labels in file view.</p></section>
    <section class="panel"><h3>Range honesty — what the printed bands mean</h3>
      <table><tr><th>Band</th><th>Stated</th><th>Measured</th></tr>
      <tr><td>P25–P75</td><td>${pct(b.stated)}</td><td>${pct(b.measured)}</td></tr>
      <tr><td>P10–P90</td><td>${pct(b.stated90)}</td><td>${pct(b.measured90)}</td></tr>
      <tr><td>Rank band (120 refits)</td><td>P10–P90</td><td>per row</td></tr>
      <tr><td>Odds deciles</td><td>stated</td><td>±${(b.oddsMae * 100).toFixed(1)} pts</td></tr></table>
      <p class="note">Bands measured held-out, printed as measured. Decoys rejected in both tables.</p>
    </section></div>
  <div class="strip floor"><span><b>Floor rows — worst net $/h:</b> ${R.floorRows.map((f) =>
    `#${f.rank} ${esc(f.name)} $${f.perHour.toFixed(0)}/h`).join(' · ')}</span>
    <span>carry charged — FARM is a wage gate, not a compliment.</span></div>`;
}

function controls(shown, total) {
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const chip = (group, val, label) => `<button class="chip ${{ verdict: verdictFilter, pos: posFilter }[group] === val ? 'on' : ''}"
    data-group="${group}" data-val="${val}">${label}</button>`;
  const vc = R.farmEcon.verdictCounts;
  return `<div class="controls">
    ${chip('verdict', 'all', `All ${R.counts.ranked}`)}${chip('verdict', 'FARM', `FARM ${vc.FARM}`)}
    ${chip('verdict', 'THIN', `THIN ${vc.THIN}`)}${chip('verdict', 'PASS', `PASS ${vc.PASS}`)}
    <input id="q" type="search" placeholder="search" value="${esc(query)}">
    <select id="cat"><option value="all">all categories</option>${cats.map((c) =>
      `<option ${c === catFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="chain"><option value="all">all chains</option>${chains.map((c) =>
      `<option ${c === chainFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    ${chip('pos', 'all', 'All ranks')}${chip('pos', '25', 'Top 25')}${chip('pos', '50', 'Top 50')}
    ${chip('pos', 'watch', '★ Watchlist 40')}
    <select id="sort">${[['rank', 'sort: rank'], ['implied', 'sort: implied'], ['odds', 'sort: odds'],
      ['perHour', 'sort: net $/h'], ['tvl', 'sort: TVL']].map(([k, l]) =>
      `<option value="${k}" ${k === sortKey ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="stake">${[3000, 6000, 12000].map((s) =>
      `<option value="${s}" ${s === stake ? 'selected' : ''}>stake $${s / 1000}k</option>`).join('')}</select>
    <button id="csv">CSV ↓</button><button id="json">JSON ↓</button>
    <span class="showing">${shown} of ${total} rows · click a row for its dossier</span></div>`;
}
function filteredRows() {
  let rows = R.rows.filter((r) =>
    (verdictFilter === 'all' || r.farm.verdict === verdictFilter) &&
    (catFilter === 'all' || r.category === catFilter) &&
    (chainFilter === 'all' || r.chains.includes(chainFilter)) &&
    (posFilter === 'all' || (posFilter === 'watch' ? r.watchlist : r.rank <= Number(posFilter))) &&
    (!watchOnly || r.watchlist) &&
    (!query || `${r.name} ${r.slug} ${r.chains.join(' ')}`.toLowerCase().includes(query.toLowerCase())));
  const key = { rank: (r) => r.rank, implied: (r) => -r.implied, odds: (r) => -r.odds,
    perHour: (r) => -farmOf(r).perHour, tvl: (r) => -r.tvl }[sortKey];
  return rows.sort((a, b) => key(a) - key(b));
}
function boardTable(rows, limit) {
  const body = rows.slice(0, limit).map((r) => { const f = farmOf(r);
    return `<tr data-slug="${r.slug}"><td>${r.rank}</td>
    <td class="proto">${esc(r.name)}${r.watchlist ? ' ★' : ''}
      <span class="sub">${r.rankLo}–${r.rankHi} · ${esc(r.category)} · ${esc(r.chains[0] || '')}</span></td>
    <td>${money(r.tvl)}</td>
    <td class="${(r.change7d ?? 0) < 0 ? 'neg' : ''}">${r.change7d === null ? '—' : `${r.change7d >= 0 ? '+' : '−'}${Math.abs(r.change7d).toFixed(1)}%`}</td>
    <td>${r.age === null ? 'undated' : `${r.age.toFixed(1)}y`}</td>
    <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
    <td><b>${money(r.implied)}</b> <span style="color:#7a7263">${money(r.lo)}–${money(r.hi)}</span></td>
    <td>$${Math.round(f.expected)}</td><td>$${Math.round(f.gas)}</td><td>$${Math.round(f.carry)}</td>
    <td>${f.hours.toFixed(1)}h</td>
    <td><span class="badge b-${r.farm.verdict}">${r.farm.verdict}</span></td>
    <td class="${f.perHour < 0 ? 'neg' : 'pos'}">$${Math.round(f.perHour)}/h</td></tr>`; }).join('');
  return `<table class="board"><tr><th>#</th><th>Protocol</th><th>TVL</th><th>7D</th><th>Age</th>
    <th>Launch odds</th><th>Implied (P25–P75)</th><th>Target</th><th>Gas</th><th>Carry</th><th>Hours</th>
    <th>Verdict</th><th>Net $/h</th></tr>${body}</table>`;
}
function dossierRail(r, full = false) {
  const d = R.derivation, f = r.farm;
  const readings = `<div class="kv"><span>Readings log / sqrt / full-age</span>
    <b>${d.readings.map((x) => money(Math.pow(10, x.logValue))).join(' · ')}</b></div>`;
  return `<aside class="panel rail"><h3>Protocol dossier · #${r.rank} of ${R.counts.ranked}</h3>
    <h2>${esc(r.name)}</h2>
    <p class="rankline">rank band #${r.rankLo}–#${r.rankHi} (120 bootstrap refits) · ${esc(r.category)} ·
    ${esc(r.chains.join(', '))} · TVL ${money(r.tvl)} · tracked ${r.age ? `${r.age.toFixed(1)}y` : 'undated'}
    with no token recorded.</p>
    <h4>How the implied value is built</h4>${readings}
    <div class="kv"><span>Mean value × odds ${pct(r.odds, 1)} (logit ${d.logit.toFixed(2)})</span><b>${money(r.implied)}</b></div>
    <div class="kv"><span>Honesty band P25–P75</span><b>${money(r.lo)} – ${money(r.hi)}</b></div>
    <div class="kv"><span>Category effect (${esc(r.category)})</span><b>${sgn(r.catEffect)} log10</b></div>
    <h4>Farm economics at the $6,000 / 10wk scenario</h4>
    <div class="kv"><span>Drop capture (35% share) · gas+carry</span><b>$${Math.round(f.expected)} · −$${Math.round(f.gas + f.carry)}</b></div>
    <div class="kv"><span>Net / per hour · time · verdict</span><b>$${Math.round(f.net)} / $${f.perHour.toFixed(1)}h · ${f.hours.toFixed(1)}h · <span class="badge b-${f.verdict}">${f.verdict}</span></b></div>
    <h4>Nearest priced peers</h4>
    <table><tr><th>Peer</th><th>TVL</th><th>Cap</th><th>Cap/TVL</th></tr>
    ${(full ? r.nearPeers : r.nearPeers.slice(0,2)).map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td><td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('')}</table>
    ${full ? `<h4>Farm plan, in short</h4><ol class="plan">${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`
      : `<p class="note">5-step farm plan + sensitivity in the file view — click any row.</p>`}
  </aside>`;
}
function boardView() {
  const rows = filteredRows();
  return `${masthead('Ranked board')}${metrics()}${accounting()}${evidence()}
  <div class="main"><section class="panel"><h3>Ranked board — by implied launch value</h3>
    ${controls(Math.min(11, rows.length), rows.length)}${boardTable(rows, 11)}
    <p class="note">${R.farmEcon.verdictCounts.FARM} of ${R.counts.ranked} clear the wage + odds gate (FARM) ·
    plan $6,000/10wk per row · target = expected drop before gas + carry · rank band from 120 refits.</p>
  </section>${dossierRail(demo())}</div>${footer()}`;
}
function footer() {
  return `<footer><span>Token Radar · implied value is this dashboard's estimate, not a promise ·
    source: ${esc(R.source)}</span><span>clean comps cap/TVL in [0.05, 2], n=${R.comps}, cap ${money(R.cap)}</span></footer>`;
}

function compactTop() {
  const c = R.counts, v = R.validation;
  return `<div class="strip" style="margin-top:6px"><span><b>${c.ranked}</b> ranked pre-token</span>
  <span><b>${c.trading}</b> live-token comps</span><span><b>${c.aside}</b> set aside with reasons</span>
  <span>${c.ranked}+${c.trading}+${c.aside}=${c.total}</span><span>watchlist ★ ${c.watchCovered}/${c.watchlist}</span>
  <span>WF miss <b>×${v.value.wfMiss.toFixed(2)}</b></span><span>Brier <b>${v.odds.brier.toFixed(3)}</b> · AUC <b>${v.odds.auc.toFixed(3)}</b></span>
  <span>honesty <b>${pct(R.bandHonesty.measured)}/${pct(R.bandHonesty.measured90)}</b></span>
  <span>checksum <b>${R.checksum}</b></span></div>`;
}
function calibration() {
  const rows = R.validation.deciles.filter((d) => d.n > 0).map((d) =>
    `<tr><td>${pct(d.stated)}</td><td><span class="bar" style="width:${Math.round(d.realised * 90)}px"></span></td>
     <td>${pct(d.realised)}</td><td>n=${d.n}</td></tr>`).join('');
  return `<table><tr><th>Stated</th><th></th><th>Realised</th><th></th></tr>${rows}</table>
    <p class="note">Held-out deciles across ${R.peers} peers; mean |stated − realised|
    ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts.</p>`;
}
function oddsCurve() {
  const pts = R.oddsCurve, W = 760, H = 112, px = (y) => 34 + y / 7 * (W - 48), py = (o) => H - 22 - o * (H - 36);
  const line = pts.map((p) => `${px(p.years).toFixed(1)},${py(p.odds).toFixed(1)}`).join(' ');
  const r = demo();
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Launch odds curve">
    ${[0, .25, .5, .75, 1].map((o) => `<line x1="34" x2="${W - 14}" y1="${py(o)}" y2="${py(o)}" stroke="#e3ddcd"/>
      <text x="2" y="${py(o) + 3}" font-size="10" fill="#7a7263">${pct(o)}</text>`).join('')}
    <polyline points="${line}" fill="none" stroke="#b5762a" stroke-width="2.5"/>
    ${r.age ? `<circle cx="${px(Math.min(7, r.age))}" cy="${py(r.odds)}" r="4.5" fill="#23201b"/>
      <text x="${px(Math.min(7, r.age)) - 8}" y="${py(r.odds) - 9}" font-size="11" font-weight="700">${esc(r.name)} ${pct(r.odds)}</text>` : ''}
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((y) => `<text x="${px(y) - 3}" y="${H - 6}" font-size="10" fill="#7a7263">${y}y</text>`).join('')}
  </svg><p class="note">Years without a token → launch odds at ${esc(r.name)}'s size/category, printed logit.
  Category launch-rate effects: ${R.catRates.slice(0,6).map(([c,v]) => `${esc(c)} ${sgn(v)}`).join(' · ')}.
  Dropping the age term is re-measured in the cover tables — the clock earns its place.</p>`;
}
function detailView() {
  const r = demo(), d = R.derivation, f = r.farm;
  const parts = d.readings.map((x) => `<div class="kv"><span>${x.reading}: ${x.parts.map(([l, feat, w]) =>
    `${esc(l)} ${feat.toFixed(2)}×${sgn(w)}`).join(' · ')} · category ${sgn(x.catEffect)}</span>
    <b>${money(Math.pow(10, x.logValue))}</b></div>`).join('');
  const oddsParts = d.oddsParts.map(([l, feat, w]) => `${esc(l)} ${feat.toFixed(2)}×${sgn(w)}`).join(' · ');
  const peers = r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
    <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('');
  const sens = R.sensitivity;
  const sensRows = sens.shares.map((sh, i) => `<tr><td>${pct(sh)}${sh === 0.35 ? ' (plan)' : ''}</td>${
    sens.grid[i].map((v) => `<td class="${v < 0 ? 'neg' : ''}">$${Math.round(v)}/h</td>`).join('')}</tr>`).join('');
  const catRates = R.catRates.slice(0, 8).map(([c, v]) => `${esc(c)} ${sgn(v)}`).join(' · ');
  return `${masthead('Protocol file')}${compactTop()}
  <div class="detail-grid">
   <section class="panel dossier"><h3>File #${r.rank} of ${R.counts.ranked}</h3><h2>${esc(r.name)}</h2>
    <p class="rankline">${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL,
    ${r.age ? `${r.age.toFixed(1)} years tracked` : 'undated'}, ${r.change7d === null ? '7d unreported' :
    `${r.change7d >= 0 ? '+' : '−'}${Math.abs(r.change7d).toFixed(1)}% in 7d`}, no token recorded.
    Launch odds ${pct(r.odds)}, implied <b>${money(r.implied)}</b> (${money(r.lo)}–${money(r.hi)}),
    rank band #${r.rankLo}–#${r.rankHi} from 120 refits.</p>
    <h4>How the implied value is built, term by term</h4>${parts}
    <div class="kv"><span>Odds logit: ${oddsParts} · base rate ${pct(d.baseRate)}</span><b>${pct(r.odds, 1)}</b></div>
    <div class="kv"><span>Implied = mean value × odds · TVL ×0.5 / ×2 sensitivity</span>
      <b>${money(r.implied)} · ${money(r.sens.half)} / ${money(r.sens.double)}</b></div>
    <h4>Farm economics at the $6,000 / 10wk scenario</h4>
    <div class="kv"><span>Expected drop capture · gas (${esc(f.chain)}) · carry 4%</span>
      <b>$${Math.round(f.expected)} · −$${Math.round(f.gas)} · −$${Math.round(f.carry)}</b></div>
    <div class="kv"><span>Net / per hour · verdict</span>
      <b>$${Math.round(f.net)} / $${f.perHour.toFixed(1)}h · <span class="badge b-${f.verdict}">${f.verdict}</span></b></div>
    <h4>Nearest priced peers — what the market pays for protocols like this</h4>
    <table><tr><th>Peer</th><th>TVL</th><th>Market cap</th><th>Cap/TVL</th></tr>${peers}</table>
    <h4>Sensitivity — net $/h by farmer drop share × position</h4>
    <table class="sens"><tr><th>Drop share \\ position</th>${sens.positions.map((p) =>
      `<th>$${p / 1000}k</th>`).join('')}</tr>${sensRows}</table>
    <p class="note">Gas + carry charged in every cell. Category rate effects: ${catRates}.</p>
    <h4>The farm plan</h4><ol class="plan">${f.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
   </section>
   <div>
    <section class="panel"><h3>The board behind this file — same page, unfiltered</h3>
      ${controls(10, R.counts.ranked)}${boardTable(R.rows, 10)}
      <p class="note">This dossier is row #${r.rank} of that board; every row opens its own file.</p></section>
    <div class="under" style="grid-template-columns:1.6fr 1fr">
      <section class="panel"><h3>Launch odds curve</h3>${oddsCurve()}</section>
      <section class="panel"><h3>Odds calibration, held out</h3>${calibration()}</section>
    </div>
   </div>
  </div>${footer()}`;
}
function filteredView() {
  const rows = filteredRows(), dist = R.farmEcon.distribution;
  const distRows = ['FARM', 'THIN', 'PASS'].map((v) => `<tr><td><span class="badge b-${v}">${v}</span></td>
    <td>${dist[v].n} rows</td><td>$${Math.round(dist[v].p25)}</td><td><b>$${Math.round(dist[v].median)}</b></td>
    <td>$${Math.round(dist[v].p75)}</td></tr>`).join('');
  return `${masthead('Filtered board')}${compactTop()}
  <div class="main"><div>
    <section class="panel"><h3>Filtered board — ${verdictFilter === 'all' ? 'all verdicts' : `${verdictFilter} only`}</h3>
      ${controls(Math.min(11, rows.length), rows.length)}${boardTable(rows, 11)}
      <p class="note">${R.farmEcon.verdictCounts.FARM} of ${R.counts.ranked} clear the wage + odds gate (FARM) ·
      plan $6,000/10wk per row · target = expected drop before gas + carry.</p></section>
    <div class="under">
      <section class="panel"><h3>Net $/h by verdict · P25 / median / P75</h3>
        <table><tr><th>Verdict</th><th>Rows</th><th>P25</th><th>Median</th><th>P75</th></tr>${distRows}</table>
        <p class="note">Floor rows, worst net $/h: ${R.floorRows.map((x) => `#${x.rank} ${esc(x.name)} $${x.perHour.toFixed(0)}/h`).join(' · ')}.
        Carry is charged in every row, so PASS rows lose money farmed — the verdict is a wage gate.</p>
        <p class="note">Terms in order and range honesty are printed on the board view; printed 2dp
        coefficients refit ${R.refitCheck.within2}/${R.refitCheck.n} rows within ±2% (median drift
        ${pct(R.refitCheck.medianDrift, 2)}). Decoys rejected: ${R.placebos.map((p) => esc(p.name)).join(', ')}.</p></section>
      <section class="panel"><h3>The wage gate, counted</h3>
        <p class="note" style="margin:0">Median FARM row: target $${Math.round(R.farmEcon.farmMedian.target)} ·
        gas $${Math.round(R.farmEcon.farmMedian.gas)} · ${R.farmEcon.farmMedian.hours.toFixed(1)}h ·
        $${Math.round(R.farmEcon.medianFarmNetPerHour)}/h net after carry. Gas by chain:
        ${R.farmEcon.gasExamples.map(([c, g]) => `${c} $${Math.round(g)}`).join(' · ')} (6 tx).
        Hours per plan ${R.farmEcon.hoursMin.toFixed(1)}–${R.farmEcon.hoursMax.toFixed(1)}h by chain count.</p>
        <h3 style="margin-top:8px">Sensitivity — demo row net $/h</h3>
        <table class="sens"><tr><th>Drop share</th>${R.sensitivity.positions.map((p) => `<th>$${p/1000}k</th>`).join('')}</tr>
        ${R.sensitivity.shares.map((sh, i) => `<tr><td>${pct(sh)}${sh === 0.35 ? ' (plan)' : ''}</td>${R.sensitivity.grid[i].map((v) => `<td>$${Math.round(v)}/h</td>`).join('')}</tr>`).join('')}</table>
        <p class="note">Farmer drop share × position, #2 Polymarket; gas + carry in every cell.</p></section>
      <section class="panel"><h3>Odds calibration, held out</h3>${calibration()}</section>
    </div></div>
  ${dossierRail(demo(), true)}</div>${footer()}`;
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
function render() {
  $('#page').innerHTML = view === 'detail' ? detailView() : view === 'filtered' ? filteredView() : boardView();
  bind();
}
function bind() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('change', fn); };
  on('#cat', (e) => { catFilter = e.target.value; render(); });
  on('#chain', (e) => { chainFilter = e.target.value; render(); });
  on('#sort', (e) => { sortKey = e.target.value; render(); });
  on('#stake', (e) => { stake = Number(e.target.value); render(); });
  const q = $('#q');
  if (q) q.addEventListener('input', (e) => { query = e.target.value;
    const pos = q.selectionStart; render(); const nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); });
  document.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
    if (ch.dataset.group === 'verdict') verdictFilter = ch.dataset.val; else posFilter = ch.dataset.val;
    render();
  }));
  const csv = $('#csv'), json = $('#json');
  if (csv) csv.addEventListener('click', () => download('token-radar.csv',
    'rank,name,slug,implied_usd,odds,verdict,net_per_hour\n' + filteredRows().map((r) =>
      [r.rank, `"${r.name}"`, r.slug, r.implied, r.odds.toFixed(3), r.farm.verdict,
       farmOf(r).perHour.toFixed(1)].join(',')).join('\n'), 'text/csv'));
  if (json) json.addEventListener('click', () => download('token-radar.json',
    JSON.stringify(filteredRows(), null, 2), 'application/json'));
  document.querySelectorAll('tr[data-slug]').forEach((tr) =>
    tr.addEventListener('click', () => { detailSlug = tr.dataset.slug; view = 'detail'; render(); }));
}
render();

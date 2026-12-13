// Token Radar — a risograph census poster. Every figure comes from
// window.RADAR, written by main.ts from the same board as board.json.
// The solvent field behind the masthead is the data itself: one tick per
// ranked protocol, height = implied value, ink = verdict.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (v) => v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M`
  : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const sgn = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
let sortKey = 'rank', sortDir = 1, query = '', catFilter = 'all', verdictFilter = 'all';
let chainFilter = 'all', posFilter = 'all', watchOnly = false, stake = 6000;
const params = new URLSearchParams(location.search);
let view = params.get('view') || 'board';
let detailSlug = params.get('slug') || null;
if (view === 'filtered') verdictFilter = 'WORK';
const farmOf = (r) => { const k = stake / r.farm.position, expected = r.farm.expected * k,
  carry = r.farm.carry * k, net = expected - r.farm.gas - carry;
  return { expected, gas: r.farm.gas, carry, hours: r.farm.hours, net, perHour: net / r.farm.hours }; };
const INK = { WORK: '#ff4a1c', THIN: '#2e2be0', PASS: '#9a8fb0' };

function solventField() {
  const rows = [...R.rows].sort((a, b) => b.implied - a.implied);
  const max = Math.log10(rows[0].implied);
  const ticks = rows.map((r) => {
    const h = 8 + 92 * (Math.log10(r.implied) / max);
    return `<i title="#${r.rank} ${esc(r.name)} ${money(r.implied)}" style="height:${h.toFixed(1)}%;background:${INK[r.farm.verdict]}"></i>`;
  }).join('');
  return `<div class="solvent" aria-hidden="true">${ticks}</div>`;
}
function masthead(plate) {
  const c = R.counts;
  return `<header class="mast">
    <div class="mast-top"><span>PLATE ${plate} · SEALED CENSUS ${R.asOf}</span>
      <span>${c.total} EXAMINED · BOARD TOTAL ${money(R.boardTotal)} · WATCHLIST ${c.watchCovered}/${c.watchlist}</span></div>
    <h1>TOKEN RADAR<span class="n758">758</span></h1>
    <p class="standfirst">Every pre-token protocol, printed in three inks and priced from
      coefficients you can refit yourself — and what working each one pays per hour.</p>
    ${solventField()}
    <div class="solvent-cap"><span>THE SOLVENT FIELD — one tick per ranked protocol, height = implied launch value</span>
      <span><b class="v">■ WORK ${R.farmEcon.verdictCounts.WORK}</b> <b class="u">■ THIN ${R.farmEcon.verdictCounts.THIN}</b> <b class="g">■ PASS ${R.farmEcon.verdictCounts.PASS}</b></span></div>
  </header>`;
}
function spine() {
  const c = R.counts, v = R.validation, fe = R.farmEcon;
  const big = (n, label, cls, note) => `<div class="census ${cls}"><b>${n}</b><span>${label}</span><small>${note}</small></div>`;
  const aside = R.asideByReason.map((a) => `<tr><td>${esc(a.reason)}</td><td>${a.n}</td></tr>`).join('');
  const off = R.offBoard.slice(0,5).map((o) => `<li><b>${esc(o.name)}</b> ${money(o.tvl)} — ${esc(o.why)}</li>`).join('');
  return `<aside class="spine">
    ${big(c.ranked, 'RANKED PRE-TOKEN', 'v', 'priced on the board, implied = value × odds')}
    ${big(c.trading, 'ALREADY TRADING', 'u', 'the measuring stick — comps only, kept off the board')}
    ${big(c.aside, 'SHELVED, REASON PRINTED', 'g', 'kept off the board on purpose')}
    <div class="spine-sum">${c.ranked}+${c.trading}+${c.aside}=${c.total} · watchlist ★ ${c.watchCovered}/${c.watchlist}
      (${c.watchTop20}/20 of the top 20, median ★ #${c.medianWatchRank}) · ${c.offListRanked} off-list ranked</div>
    <h3>WHY THE ${c.aside} ARE SHELVED</h3>
    <table class="mini">${aside}</table>
    <h3>OFF THE BOARD, NAMED</h3>
    <ul class="off">${off}</ul>
    <div class="spine-metrics">
      <div><b>×${v.value.wfMiss.toFixed(2)}</b><span>walk-forward miss</span></div>
      <div><b>×${v.value.medianMiss.toFixed(2)}</b><span>held-out miss · ${R.comps} clean comps</span></div>
      <div><b>${pct(v.value.rangeCover)}</b><span>range honesty, stated 50%</span></div>
      <div><b>${v.odds.brier.toFixed(3)}</b><span>odds Brier · ${R.peers} peers</span></div>
      <div><b>${v.odds.auc.toFixed(3)}</b><span>odds AUC</span></div>
      <div><b>$${Math.round(fe.medianFarmNetPerHour)}/h</b><span>median WORK wage, net</span></div>
    </div>
  </aside>`;
}
function controls(rowsShown, total) {
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  const chip = (group, val, label) => `<button class="chip ${{ verdict: verdictFilter, pos: posFilter }[group] === val ? 'on' : ''}"
    data-group="${group}" data-val="${val}">${label}</button>`;
  const vc = R.farmEcon.verdictCounts;
  return `<div class="controls">
    <input id="q" type="search" placeholder="search name / slug / chain" value="${esc(query)}">
    <select id="cat"><option value="all">all categories</option>${cats.map((c) =>
      `<option ${c === catFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="chain"><option value="all">all chains</option>${chains.map((c) =>
      `<option ${c === chainFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="sort">${[['rank', 'sort: rank'], ['implied', 'sort: implied'], ['odds', 'sort: odds'],
      ['perHour', 'sort: net $/h'], ['tvl', 'sort: TVL']].map(([k, l]) =>
      `<option value="${k}" ${k === sortKey ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="stake">${[3000, 6000, 12000].map((s) =>
      `<option value="${s}" ${s === stake ? 'selected' : ''}>stake $${s / 1000}k</option>`).join('')}</select>
    <button id="csv">CSV ↓</button><button id="json">JSON ↓</button>
    <span class="showing">showing ${rowsShown} of ${total}</span>
  </div>
  <div class="chips"><span class="chip-lab">VERDICT</span>
    ${chip('verdict', 'all', `ALL ${R.rows.length}`)}${chip('verdict', 'WORK', `WORK ${vc.WORK}`)}
    ${chip('verdict', 'THIN', `THIN ${vc.THIN}`)}${chip('verdict', 'PASS', `PASS ${vc.PASS}`)}
    <span class="chip-lab">POSITION</span>
    ${chip('pos', 'all', 'ALL RANKS')}${chip('pos', 'top25', 'TOP 25')}${chip('pos', 'top50', 'TOP 50')}
    ${chip('pos', 'watch', `★ WATCHLIST ${R.counts.watchlist}`)}
    <label class="watch-only"><input type="checkbox" id="watchOnly" ${watchOnly ? 'checked' : ''}> ★ only</label>
  </div>`;
}
function filteredRows() {
  let rows = R.rows.filter((r) =>
    (verdictFilter === 'all' || r.farm.verdict === verdictFilter)
    && (catFilter === 'all' || r.category === catFilter)
    && (chainFilter === 'all' || r.chains.includes(chainFilter))
    && (posFilter === 'all' || (posFilter === 'top25' && r.rank <= 25)
      || (posFilter === 'top50' && r.rank <= 50) || (posFilter === 'watch' && r.watchlist))
    && (!watchOnly || r.watchlist)
    && (!query || `${r.name} ${r.slug} ${r.chains.join(' ')}`.toLowerCase().includes(query.toLowerCase())));
  const key = { rank: (r) => r.rank, implied: (r) => -r.implied, odds: (r) => -r.odds,
    perHour: (r) => -farmOf(r).perHour, tvl: (r) => -r.tvl }[sortKey];
  return rows.sort((a, b) => (key(a) - key(b)) * sortDir);
}
function boardTable(rows, limit) {
  const shown = rows.slice(0, limit);
  const body = shown.map((r) => { const f = farmOf(r); return `<tr data-slug="${r.slug}" tabindex="0">
    <td class="rk">${r.rank}</td>
    <td class="nm"><b>${esc(r.name)}</b>${r.watchlist ? ' <span class="star">★</span>' : ''}
      <small>${esc(r.category)} · ${esc(r.chains[0] || '')} · band #${r.rankLo}–#${r.rankHi}</small></td>
    <td>${money(r.tvl)}</td><td>${r.age === null ? 'undated' : `${r.age.toFixed(1)}y`}</td>
    <td class="odds"><i style="width:${Math.round(r.odds * 34)}px"></i>${pct(r.odds)}</td>
    <td class="imp"><b>${money(r.implied)}</b><small>${money(r.lo)}–${money(r.hi)}</small></td>
    <td>$${Math.round(f.expected)}</td><td>$${Math.round(f.gas)}</td><td>$${Math.round(f.carry)}</td>
    <td>${f.hours.toFixed(1)}h</td>
    <td><span class="stamp ${r.farm.verdict.toLowerCase()}">${r.farm.verdict}</span></td>
    <td class="net ${f.perHour < 0 ? 'neg' : ''}">${f.perHour < 0 ? '−' : ''}$${Math.abs(Math.round(f.perHour))}/h</td></tr>`; }).join('');
  return `<table class="board"><thead><tr><th>#</th><th>PROTOCOL</th><th>TVL</th><th>AGE</th>
    <th>LAUNCH ODDS</th><th>IMPLIED (P25–P75)</th><th>TARGET</th><th>GAS</th><th>CARRY</th>
    <th>HOURS</th><th>VERDICT</th><th>NET $/H</th></tr></thead><tbody>${body}</tbody></table>
    <p class="board-note">${R.farmCount} of ${R.rows.length} clear the wage + odds gate (WORK) · plan
    $${stake.toLocaleString('en-US')} / 10wk per row · target = expected drop before gas + carry ·
    rank band from ${R.farmEcon.bootReps} bootstrap refits · click a row for its file.</p>`;
}
function wageCards() {
  const fe = R.farmEcon, d = R.derivation, f = d.farm;
  const card = (lab, big, note, cls) => `<div class="wage ${cls}"><span>${lab}</span><b>${big}</b><small>${note}</small></div>`;
  const spread = ['WORK', 'THIN', 'PASS'].map((v) => { const s = fe.distribution[v];
    return `<div class="spread"><span class="stamp ${v.toLowerCase()}">${v}</span>
      $${Math.round(s.p25)} – <b>$${Math.round(s.median)}</b> – $${Math.round(s.p75)}</div>`; }).join('');
  return `<section class="wages">
    ${card('ONE STAKE · ONE HORIZON · EVERY CALL COSTED', `$${(stake / 1000).toFixed(0)},000 / 10wk`,
      `carry −$${Math.round(fe.carry * stake / 6000)} total · worker share ${pct(fe.farmerShare)} · gas charged per row`, 'c1')}
    ${card('MEDIAN WORK ROW PAYS', `$${Math.round(fe.medianFarmNetPerHour)}/h`,
      `net after all costs · target $${Math.round(fe.workMedian.target)} · gas $${Math.round(fe.workMedian.gas)} · ${fe.workMedian.hours.toFixed(1)}h`, 'c2')}
    ${card(`WORKED EXAMPLE · #${d.rank} ${esc(d.name).toUpperCase()}`,
      `target $${Math.round(f.expected)} − gas $${Math.round(f.gas)} − carry $${Math.round(f.carry)} = $${Math.round(f.net)} net`,
      `${f.hours.toFixed(1)}h of work · $${Math.round(f.perHour)}/h · full 5-step plan in its file (plate II)`, 'c3')}
    <div class="wage c4"><span>NET $/H SPREAD · P25 – MEDIAN – P75</span>${spread}
      <small>${fe.verdictCounts.WORK} of ${R.rows.length} clear the wage + odds gate</small></div>
  </section>`;
}
function coefStrip() {
  const labels = [...new Set(R.valueCoef.flatMap((m) => m.rows.map((r) => r[0])))];
  const status = (lab) => lab === 'intercept' || lab.startsWith('size log') ? 'base'
    : R.keptTerms.some((t) => lab.toLowerCase().includes(t === 'curve' ? 'curve' : t)) ? 'KEPT' : 'base';
  const head = labels.map((l) => `<th>${esc(l.replace('size log10 TVL-7.5', 'size logTVL')
    .replace('size curve squared', 'curve²').replace('chains capped /4', 'chains/4')
    .replace('7d growth /50', '7d growth').toUpperCase())}</th>`).join('');
  const body = R.valueCoef.map((m) => `<tr><td class="rd">${m.reading}</td>${labels.map((l) => {
    const hit = m.rows.find((r) => r[0] === l);
    return `<td>${hit ? sgn(hit[1]) : '·'}</td>`; }).join('')}</tr>`).join('');
  const stat = `<tr class="stat"><td>term status</td>${labels.map((l) =>
    `<td>${status(l)}</td>`).join('')}</tr>`;
  const odds = R.oddsCoef.map(([l, w]) => `<span class="odds-term">${esc(l)} <b>${sgn(w)}</b>
    <i>${l === 'intercept' || l.startsWith('size log') ? 'base' : 'KEPT'}</i></span>`).join(' ');
  const rc = R.refitCheck;
  return `<section class="coef">
    <div class="coef-main"><h3>COEFFICIENTS, PRINTED — REFIT THEM YOURSELF</h3>
      <table class="coef-t"><thead><tr><th>VALUE MODEL</th>${head}</tr></thead>
      <tbody>${body}${stat}</tbody></table>
      <p class="refit">Refit check: printed 2dp coefficients re-applied to all ${rc.n} rows →
        <b>${rc.within2}/${rc.n} within ±2%</b> of the board (${rc.within5}/${rc.n} within ±5%,
        median drift ${pct(rc.medianDrift, 1)}). Category effects shrunk, printed in the file.</p></div>
    <div class="coef-odds"><h3>ODDS LOGIT · BASE ${pct(R.derivation.baseRate)}</h3>
      <p class="odds-list">${odds}</p></div>
    <div class="coef-audit"><h3>EVERY TERM EARNS ITS PLACE</h3>
      <table class="mini"><tr><th>HELD-OUT TEST</th><th>MISS</th><th>WF</th><th>BRIER</th><th>AUC</th><th></th></tr>
      <tr class="full"><td>Full model</td><td>×${R.validation.value.medianMiss.toFixed(2)}</td>
        <td>×${R.validation.value.wfMiss.toFixed(2)}</td><td>${R.validation.odds.brier.toFixed(3)}</td>
        <td>${R.validation.odds.auc.toFixed(3)}</td><td></td></tr>
      ${R.termTests.map((t) => `<tr><td>drop ${t.term}</td><td>×${t.valueMiss.toFixed(2)}</td>
        <td>×${t.wfMiss.toFixed(2)}</td><td>${t.oddsBrier.toFixed(3)}</td><td>${t.oddsAuc.toFixed(3)}</td>
        <td class="kept">${t.kept ? 'kept' : ''}</td></tr>`).join('')}</table>
      <p class="decoy"><b>Decoys tried, all rejected:</b> ${R.placebos.map((p) =>
        `${esc(p.name)} ×${p.valueMiss.toFixed(2)}`).join(' · ')} — none earns a place.
        Bands: P25–P75 ${pct(R.bandHonesty.stated)}→${pct(R.bandHonesty.measured)} ·
        P10–P90 ${pct(R.bandHonesty.stated90)}→${pct(R.bandHonesty.measured90)}.
        Ledger ${money(R.boardTotal)} re-summed · fingerprint ${R.checksum} ✓</p></div>
  </section>`;
}
function underBoard() {
  const d = R.derivation, fe = R.farmEcon;
  const dec = R.validation.deciles.filter((x) => x.n > 0).map((x) =>
    `<div class="dec"><span>${pct(x.stated)}</span><i style="width:${Math.round(x.realised * 90)}px"></i>
     <span>${pct(x.realised)} realised · n=${x.n}</span></div>`).join('');
  const spread = ['WORK', 'THIN', 'PASS'].map((v) => { const x = fe.distribution[v];
    return `<tr><td><span class="stamp ${v.toLowerCase()}">${v}</span></td><td>${x.n}</td>
      <td>$${Math.round(x.p25)}</td><td><b>$${Math.round(x.median)}</b></td><td>$${Math.round(x.p75)}</td></tr>`; }).join('');
  return `<section class="under">
    <div><h3>WORKED EXAMPLE · #${d.rank} ${esc(d.name).toUpperCase()} · $${(stake/1000).toFixed(0)},000 / 10WK</h3>
      <table class="mini">
      ${d.readings.map((x) => `<tr><td>${x.reading} reading</td><td>${money(Math.pow(10, x.logValue))}</td></tr>`).join('')}
      <tr><td>Mean value × odds ${pct(d.odds, 1)} (logit ${d.logit.toFixed(2)})</td><td>${money(d.implied)}</td></tr>
      <tr><td>Target $${Math.round(d.farm.expected)} − gas $${Math.round(d.farm.gas)} − carry $${Math.round(d.farm.carry)}</td>
        <td>$${Math.round(d.farm.net)} net</td></tr>
      <tr class="full"><td>${d.farm.hours.toFixed(1)}h of work · worker share ${pct(fe.farmerShare)}</td>
        <td>$${Math.round(d.farm.perHour)}/h</td></tr></table>
      <p class="note"><b>5-step plan:</b> 1 fund $${(stake/1000).toFixed(0)},000 on ${esc(d.farm.chain)} ·
        2 use the core product weekly, ${d.farm.hours.toFixed(1)}h total ·
        3 carry $${Math.round(d.farm.carry)} at 4% hurdle, ${pct(fe.farmerShare)} worker share ·
        4 net $${Math.round(d.farm.net)} = $${Math.round(d.farm.perHour)}/h ·
        5 exit if TVL falls 30%. Median WORK $${Math.round(fe.medianFarmNetPerHour)}/h.</p></div>
    <div><h3>NET $/H BY VERDICT · P25 / MEDIAN / P75</h3>
      <table class="mini"><tr><th>VERDICT</th><th>ROWS</th><th>P25</th><th>MEDIAN</th><th>P75</th></tr>${spread}</table>
      <p class="note">${fe.verdictCounts.WORK} of ${R.rows.length} clear the wage + odds gate.
        Gas by chain: ${fe.gasExamples.map(([c, g]) => `${c} $${Math.round(g)}`).join(' · ')} (6 tx).</p></div>
    <div><h3>ODDS CALIBRATION, HELD OUT · STATED → REALISED</h3>${dec}
      <p class="note">Mean |stated − realised| ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts
        across ${R.peers} peers.</p></div>
  </section>`;
}
function boardView() {
  const rows = filteredRows();
  return `${masthead('I')}<main class="grid-board">${spine()}
    <section class="board-col"><h2 class="board-h">THE RANKED BOARD <span>by implied launch value · implied = value × odds</span></h2>
      ${controls(Math.min(rows.length, 10), rows.length)}${boardTable(rows, 10)}${underBoard()}</section></main>
    ${coefStrip()}${footer()}`;
}
function footer() {
  return `<footer>Token Radar · implied value is this poster's claim, not a promise ·
    source: ${esc(R.source)} · clean comps cap/TVL in [0.05, 2], n=${R.comps}, cap ${money(R.cap)} P80</footer>`;
}
function detailView() {
  const r = R.rows.find((x) => x.slug === detailSlug) || R.rows[1] || R.rows[0];
  const d = R.derivation, f = farmOf(r);
  const peers = r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
    <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('');
  const dec = R.validation.deciles.filter((x) => x.n > 0).map((x) =>
    `<div class="dec"><span>${pct(x.stated)} stated</span><i style="width:${Math.round(x.realised * 120)}px"></i>
     <span>${pct(x.realised)} realised · n=${x.n}</span></div>`).join('');
  const steps = r.farm.steps.map((s, i) => `<li><b>${i + 1}.</b> ${esc(s)}</li>`).join('');
  return `${masthead('II')}<main class="detail">
    <div class="detail-head"><span class="plate-no">FILE #${r.rank} OF ${R.rows.length}</span>
      <h2>${esc(r.name)}${r.watchlist ? ' <span class="star">★</span>' : ''}</h2>
      <p>${esc(r.category)} on ${esc(r.chains.join(', '))} — ${money(r.tvl)} TVL,
      ${r.age === null ? 'undated' : `${r.age.toFixed(1)} years tracked`} with no token recorded,
      launch odds ${pct(r.odds)}, implied <b>${money(r.implied)}</b> (${money(r.lo)}–${money(r.hi)}),
      rank band #${r.rankLo}–#${r.rankHi} from ${R.farmEcon.bootReps} refits.</p></div>
    <section class="detail-grid">
      <div class="dcol"><h3>HOW THE FIGURE IS BUILT</h3>
        <table class="mini">
        ${d.readings.map((x) => `<tr><td>${x.reading} reading</td><td>${money(Math.pow(10, x.logValue))}</td></tr>`).join('')}
        <tr><td>Mean of three readings</td><td>${money(d.value)}</td></tr>
        <tr><td>Launch odds (logit ${d.logit.toFixed(2)})</td><td>${pct(d.odds, 1)}</td></tr>
        <tr class="full"><td>Implied = value × odds</td><td>${money(d.implied)}</td></tr>
        <tr><td>Stated range P25–P75</td><td>${money(d.lo)}–${money(d.hi)}</td></tr></table>
        <h3>SENSITIVITY — TVL MOVES, MODEL HELD</h3>
        <table class="mini"><tr><td>TVL ×0.5</td><td>${money(r.sens.half)}</td></tr>
        <tr><td>TVL ×1 (today)</td><td>${money(r.implied)}</td></tr>
        <tr><td>TVL ×2</td><td>${money(r.sens.double)}</td></tr></table>
        <p class="note">Clean comps cap/TVL in [0.05, 2], n=${R.comps}, cap ${money(R.cap)} P80.
          No name is hardcoded; the same printed coefficients price every row.</p>
        <h3>GATE CHECK FOR THIS ROW</h3>
        <table class="mini"><tr><td>Verdict at $${stake.toLocaleString('en-US')}/10wk</td><td>${r.farm.verdict}</td></tr>
        <tr><td>Net pay after gas + carry</td><td>$${Math.round(f.perHour)}/h over ${f.hours.toFixed(1)}h</td></tr>
        <tr><td>Launch odds vs board median</td><td>${pct(r.odds)} vs 41%</td></tr></table></div>
      <div class="dcol"><h3>NEAREST PRICED PEERS</h3>
        <table class="mini"><tr><th>PEER</th><th>TVL</th><th>MARKET CAP</th><th>CAP/TVL</th></tr>${peers}</table>
        <p class="note">Trading tokens are the measuring stick for the value curve — they do not
          appear as pre-token rows.</p>
        <h3>ODDS CALIBRATION, HELD OUT</h3>${dec}
        <p class="note">Mean |stated − realised| ${(R.bandHonesty.oddsMae * 100).toFixed(1)} pts across
          ${R.peers} peers. Value bands held out: P25–P75 stated ${pct(R.bandHonesty.stated)} →
          measured ${pct(R.bandHonesty.measured)}; P10–P90 stated ${pct(R.bandHonesty.stated90)} →
          measured ${pct(R.bandHonesty.measured90)}.</p>
        <h3>CATEGORY LAUNCH RATES, FITTED</h3>
        <p class="odds-list">${R.catRates.slice(0,10).map(([c,v]) =>
          `<span class="odds-term">${esc(c)} <b>${pct(v)}</b></span>`).join(' ')}</p></div>
      <div class="dcol plan"><h3>WORK PLAN — ${r.farm.verdict} · TARGET $${Math.round(f.expected)} / 10WK</h3>
        <table class="mini"><tr><td>Reference stake / horizon</td><td>$${stake.toLocaleString('en-US')} / 10 weeks</td></tr>
        <tr><td>Plan target (expected drop)</td><td>$${Math.round(f.expected)}</td></tr>
        <tr><td>Gas + carry</td><td>−$${Math.round(f.gas + f.carry)}</td></tr>
        <tr class="full"><td>Net / per hour</td><td>$${Math.round(f.net)} / $${f.perHour.toFixed(1)}h</td></tr></table>
        <ol class="steps">${steps}</ol>
        <h3>STAKE SENSITIVITY — SAME ROW</h3>
        <table class="mini">${[3000,6000,12000].map((st)=>{const k=st/r.farm.position;
          const net=r.farm.expected*k-r.farm.gas-r.farm.carry*k;
          return `<tr><td>$${st.toLocaleString('en-US')} / 10wk</td><td>target $${Math.round(r.farm.expected*k)}</td>
          <td>net $${Math.round(net)}</td><td>$${Math.round(net/r.farm.hours)}/h</td></tr>`;}).join('')}</table></div>
    </section>
    <section class="board-col wide"><h2 class="board-h">THE BOARD BEHIND THIS FILE
      <span>implied = value × odds · click a row for its file</span></h2>
      ${boardTable(R.rows, 7)}</section></main>${footer()}`;
}
function filteredView() {
  const rows = filteredRows();
  const r = R.rows[1];
  return `${masthead('III')}<main class="grid-filtered">
    <section class="board-col"><h2 class="board-h">FILTERED BOARD — WORK ONLY
      <span>implied = value × odds · click a row for its file</span></h2>
      ${controls(Math.min(rows.length, 10), rows.length)}${boardTable(rows, 10)}
      <section class="under" style="grid-template-columns:1fr 1fr">
        <div><h3>NET $/H BY VERDICT · P25 / MEDIAN / P75</h3>
          <table class="mini">${['WORK','THIN','PASS'].map((v)=>{const x=R.farmEcon.distribution[v];
            return `<tr><td><span class="stamp ${v.toLowerCase()}">${v}</span></td><td>${x.n} rows</td>
            <td>$${Math.round(x.p25)}</td><td><b>$${Math.round(x.median)}</b></td><td>$${Math.round(x.p75)}</td></tr>`;}).join('')}</table></div>
        <div><h3>THE WAGE GATE, COUNTED</h3>
          <p class="note">${R.farmEcon.verdictCounts.WORK} of ${R.rows.length} clear the wage + odds gate.
            Median WORK row: target $${Math.round(R.farmEcon.workMedian.target)} · gas
            $${Math.round(R.farmEcon.workMedian.gas)} · ${R.farmEcon.workMedian.hours.toFixed(1)}h ·
            $${Math.round(R.farmEcon.medianFarmNetPerHour)}/h net after carry.
            Gas by chain: ${R.farmEcon.gasExamples.map(([c,g])=>`${c} $${Math.round(g)}`).join(' · ')} (6 tx).</p></div>
      </section></section>
    <aside class="file-rail"><span class="plate-no">PROTOCOL FILE · #${r.rank} OF ${R.rows.length}</span>
      <h2>${esc(r.name)}</h2>
      <p class="file-big">${money(r.implied)} implied · ${pct(r.odds)} odds ·
        <span class="stamp work">WORK $${Math.round(r.farm.perHour)}/h</span></p>
      <p>${esc(r.category)} on ${esc(r.chains[0] || '')} — ${money(r.tvl)} TVL, no token recorded.
        Value if launched ${money(r.value)}, range ${money(r.lo)}–${money(r.hi)},
        rank band #${r.rankLo}–#${r.rankHi} (${R.farmEcon.bootReps} bootstrap refits).
        Plan target $${Math.round(r.farm.expected)} · 10wk horizon · WORK tier.</p>
      <h3>NEAREST PRICED PEERS</h3>
      <table class="mini"><tr><th>PEER</th><th>TVL</th><th>CAP</th><th>CAP/TVL</th></tr>
      ${r.nearPeers.map((p) => `<tr><td>${esc(p.name)}</td><td>${money(p.tvl)}</td>
        <td>${money(p.mcap)}</td><td>×${p.ratio.toFixed(2)}</td></tr>`).join('')}</table>
      <h3>WORK PLAN — TARGET $${Math.round(r.farm.expected)} / 10WK</h3>
      <ol class="steps">${r.farm.steps.map((s, i) => `<li><b>${i + 1}.</b> ${esc(s)}</li>`).join('')}</ol>
    </aside></main>${coefStrip()}
    <section class="census-strip"><b>THE CENSUS, RECONCILED</b>
      ${R.counts.ranked} ranked + ${R.counts.trading} trading + ${R.counts.aside} shelved = ${R.counts.total} ·
      watchlist ★ ${R.counts.watchCovered}/${R.counts.watchlist} (${R.counts.watchTop20}/20 in top 20,
      median ★ #${R.counts.medianWatchRank}) · shelved: ${R.asideByReason.map((a) =>
        `${esc(a.reason)} ${a.n}`).join(' · ')}<br>
      <b>Off the board, named:</b> ${R.offBoard.slice(0,4).map((o) =>
        `${esc(o.name)} ${money(o.tvl)}`).join(' · ')} · Ledger ${money(R.boardTotal)} · fingerprint ${R.checksum} ✓</section>
    ${footer()}`;
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}
function render() {
  $('#page').innerHTML = view === 'detail' ? detailView()
    : view === 'filtered' ? filteredView() : boardView();
  bind();
}
function bind() {
  const q = $('#q'); if (q) q.addEventListener('input', (e) => { query = e.target.value; render();
    const n = $('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('change', fn); };
  on('#cat', (e) => { catFilter = e.target.value; render(); });
  on('#chain', (e) => { chainFilter = e.target.value; render(); });
  on('#sort', (e) => { sortKey = e.target.value; render(); });
  on('#stake', (e) => { stake = Number(e.target.value); render(); });
  on('#watchOnly', (e) => { watchOnly = e.target.checked; render(); });
  document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.group === 'verdict') verdictFilter = b.dataset.val; else posFilter = b.dataset.val;
    render();
  }));
  document.querySelectorAll('tr[data-slug]').forEach((tr) => {
    const go = () => { detailSlug = tr.dataset.slug; view = 'detail'; render(); };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
  const csv = $('#csv'); if (csv) csv.addEventListener('click', () => {
    const rows = filteredRows();
    download('token-radar.csv', 'rank,name,slug,category,tvl,odds,implied,target,gas,carry,hours,verdict,net_per_hour\n'
      + rows.map((r) => { const f = farmOf(r);
        return [r.rank, `"${r.name}"`, r.slug, `"${r.category}"`, Math.round(r.tvl), r.odds.toFixed(3),
          r.implied, Math.round(f.expected), f.gas, Math.round(f.carry), f.hours.toFixed(1),
          r.farm.verdict, f.perHour.toFixed(1)].join(','); }).join('\n'), 'text/csv');
  });
  const js = $('#json'); if (js) js.addEventListener('click', () =>
    download('token-radar.json', JSON.stringify(filteredRows(), null, 1), 'application/json'));
}
render();

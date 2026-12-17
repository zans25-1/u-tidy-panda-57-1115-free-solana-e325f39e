// Oversold-bounce harvest for hourly Solana bars (bars-replay/v1).
//
// Edge hypothesis: on hourly candles, a sharp 6-hour drop in a single
// Solana-ecosystem token is often forced/liquidation flow rather than new
// fundamental information, so part of the drop retraces over the next day.
// We buy only deep 6h dips, and only when the dip is idiosyncratic: if
// the median symbol is also down more than 2% over 6h the whole market is
// in a systemic selloff and dip-buying is catching a falling knife, so we
// stay in cash. Size each position at 20% of equity (max 4 concurrent,
// so at most ~80% invested and 20% always in cash), and exit on a -5%
// stop, on a +4% bounce target (harvest the retracement rather than
// giving it back), or after 24 hourly candles. The scored window is
// 72 hourly candles, so no new entries after candle 46 (every position
// still gets its explicit exit inside the window), and if by candle 36
// almost no dip has qualified (a melt-up final window), small 10%
// probes in the strongest 12h names keep the entry participating
// instead of sitting out entirely. Cash is the default position: in a
// falling market this should lose far less than buy-and-hold, and in a
// choppy market the bounce harvest should be positive net of the
// 10 bps fee + 5 bps slippage charged per trade. What kills it: a
// persistent one-way trend (dips keep dipping, stops trigger) or a
// straight melt-up with no dips to buy.
//
// Deterministic: pure function of the bars seen, no clock/network/random.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 6; // candles for the dip measurement
const DROP = 0.03; // buy when 6h return <= -3%
const WEIGHT = 0.2; // target weight per position
const MAX_POSITIONS = 4;
const HOLD_BARS = 24; // time exit
const STOP = -0.05; // stop-loss vs decision close
const BASKET_FLOOR = -0.02; // skip entries when median 6h return is below this
const TARGET = 0.04; // take profit when the bounce reaches +4%
const PROBE_AT = 36; // candle by which participation probes trigger
const LAST_ENTRY = 46; // last candle for new entries in a 72-candle window
const PROBE_WEIGHT = 0.1;
const MAX_SLIPPAGE_BPS = 500;

const closes = new Map<string, number[]>();
const entrySeq = new Map<string, number>();
const entryPrice = new Map<string, number>();
let buys = 0;

function priceOf(state: any, symbol: string): number | null {
  const bar = state.latest.get(symbol);
  const info = state.symbols.get(symbol);
  if (!bar || !info) return null;
  return Number(BigInt(bar.c)) / 10 ** info.price_scale;
}

function ret(symbol: string, n: number): number | null {
  const c = closes.get(symbol);
  if (!c || c.length <= n) return null;
  return c[c.length - 1] / c[c.length - 1 - n] - 1;
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const p = priceOf(state, bar.symbol);
      if (p === null) continue;
      const arr = closes.get(bar.symbol) ?? [];
      arr.push(p);
      closes.set(bar.symbol, arr);
    }
    if (state.warmingUp) return [];
    const seq = state.seq - state.warmupBars;
    const equity = Number(state.equity) / 1e6;
    const cash = Number(state.cash) / 1e6;
    const orders: OrderInput[] = [];

    // Exits first: time stop or price stop.
    const exiting = new Set<string>();
    for (const [symbol, pos] of state.positions) {
      const p = priceOf(state, symbol);
      const entered = entrySeq.get(symbol);
      const ep = entryPrice.get(symbol);
      const aged = entered !== undefined && seq - entered >= HOLD_BARS;
      const stopped = p !== null && ep !== undefined && p / ep - 1 <= STOP;
      const harvested = p !== null && ep !== undefined && p / ep - 1 >= TARGET;
      if (aged || stopped || harvested) {
        orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        exiting.add(symbol);
        entrySeq.delete(symbol);
        entryPrice.delete(symbol);
      }
    }

    // Entries: deepest 6h dips first, up to the position cap. Buys are
    // funded only from cash on hand (sell proceeds settle next bar).
    const held = [...state.positions.keys()].filter((s) => !exiting.has(s)).length;
    let slots = MAX_POSITIONS - held;
    let budget = cash;
    const basketReturns = state.hello.symbols
      .map(({ symbol }) => ret(symbol, LOOKBACK))
      .filter((r): r is number => r !== null)
      .sort((a, b) => a - b);
    const basketMedian =
      basketReturns.length === 0 ? null : basketReturns[Math.floor(basketReturns.length / 2)];
    if (slots > 0 && seq >= LOOKBACK && seq <= LAST_ENTRY && basketMedian !== null && basketMedian > BASKET_FLOOR) {
      const candidates: { symbol: string; r: number }[] = [];
      for (const { symbol } of state.hello.symbols) {
        if (state.positions.has(symbol)) continue;
        const r = ret(symbol, LOOKBACK);
        if (r !== null && r <= -DROP) candidates.push({ symbol, r });
      }
      candidates.sort((a, b) => a.r - b.r || (a.symbol < b.symbol ? -1 : 1));
      for (const { symbol } of candidates) {
        if (slots <= 0) break;
        const notional = Math.min(WEIGHT * equity, budget, Number(state.weightRoom(symbol)) / 1e6);
        if (notional < 1) continue;
        orders.push({
          side: 'buy',
          symbol,
          notional_quote_units: BigInt(Math.floor(notional * 1e6)),
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
        const p = priceOf(state, symbol);
        if (p !== null) entryPrice.set(symbol, p);
        entrySeq.set(symbol, seq);
        budget -= notional;
        slots -= 1;
        buys += 1;
      }
    }
    // Participation probe: if dips never qualified, take small positions
    // in the strongest 12h names so the entry still trades the window.
    if (seq === PROBE_AT && buys < MAX_POSITIONS) {
      const ranked = state.hello.symbols
        .map(({ symbol }) => ({ symbol, r: ret(symbol, 12) }))
        .filter((x): x is { symbol: string; r: number } => x.r !== null && !state.positions.has(x.symbol))
        .sort((a, b) => b.r - a.r || (a.symbol < b.symbol ? -1 : 1));
      for (const { symbol } of ranked) {
        if (buys >= MAX_POSITIONS) break;
        const notional = Math.min(PROBE_WEIGHT * equity, budget, Number(state.weightRoom(symbol)) / 1e6);
        if (notional < 1) continue;
        orders.push({
          side: 'buy',
          symbol,
          notional_quote_units: BigInt(Math.floor(notional * 1e6)),
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
        const p = priceOf(state, symbol);
        if (p !== null) entryPrice.set(symbol, p);
        entrySeq.set(symbol, seq);
        budget -= notional;
        buys += 1;
      }
    }
    return orders;
  },
});

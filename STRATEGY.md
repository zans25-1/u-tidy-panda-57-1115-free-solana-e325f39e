# Strategy: idiosyncratic oversold-bounce harvest

## Edge hypothesis (written before parameter tuning)

On hourly candles, a sharp 6-hour drop in a single Solana-ecosystem token
is often forced/liquidation flow rather than new fundamental information,
so part of the drop retraces over the next day. The harvest only works
when the drop is idiosyncratic: if the whole basket is crashing, dip-buying
catches a falling knife. Cash is therefore the default position, exposure
is capped (20% per name, max 4 names), and exits harvest the retracement
(+4%) instead of giving it back over a long hold. What kills it: a
persistent one-way trend in the bought names (stops trigger) or a straight
melt-up with no dips (mitigated by small participation probes).

## Rules

- Entry: 6h return ≤ −3% and median-symbol 6h return > −2%; deepest dips
  first; 20% of equity each, max 4 concurrent; entries only on candles
  6–46 of the 72-candle scored window.
- Exit: +4% target, −5% stop, or 24 candles, whichever first.
- Participation probe: if fewer than 4 buys by candle 36, buy the
  strongest 12h names at 10% each until 4 buys are reached.
- Orders fill next candle open per the harness; max slippage 500 bps;
  buys funded only from cash on hand.

## Validation (dev window, official grade-local, process driver)

Dev window is a downtrend: buy-and-hold baseline net PnL −$869.34
(7 trades, max drawdown 10.9%) on $10,000 capital.

| Version | Net PnL | Trades | Fees | Max DD | 2×-fee PnL |
|---|---|---|---|---|---|
| v1 plain dip-buy | −$162.03 | 20 | $43.14 | 7.8% | −$204.97 |
| v2 + systemic-crash basket gate | +$18.38 | 8 | $15.95 | 2.2% | +$2.43 |
| v3 + 4% bounce target, probe | +$192.67 | 8 | $16.38 | 0.6% | +$176.12 |
| v4 + 72-candle window timing (final) | +$198.33 | 8 | $14.34 | 0.7% | +$183.80 |

Final version beats buy-and-hold by about $1,068 on dev, is positive at
2× fees, and its per-block PnL split is +$198.33 in the first half and
$0.00 in the second (by design it stops entering after candle 46, inside
the 72-candle scored window). A local simulator approximating the harness
(fee 10 bps + slippage 5 bps + pool impact) shows the result stays
positive under ±20% perturbations of drop threshold, hold length, target,
basket floor, weight and lookback. Caveats: only 4 round trips on dev and
profit is concentrated in RAY (+$136.77 of +$198.33), so the dev margin is
haircut heavily when estimating the unseen 72h final window.

# Free Solana Hourly Bars Sprint — oversold-bounce harvest

[![make.fun bounty](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e)
[![rank](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e/zans25-1/u-tidy-panda-57-1115-free-solana-e325f39e/rank.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e)
[![reward](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e/zans25-1/u-tidy-panda-57-1115-free-solana-e325f39e/reward.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e)

Entry for the [make.fun bounty](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e)
"Free Solana Hourly Bars Sprint: 72h Net PnL (Top 10 Paid)" — an offline,
deterministic hourly trading bot for the `agent-fun/bars-replay/v1` harness
over FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH and WIF.

## Strategy in one paragraph

Cash is the default position. The bot buys only idiosyncratic oversold
dips: a symbol down at least 3% over 6 hourly candles while the median
symbol is down no more than 2% (so it is not a systemic selloff). Each
position is 20% of equity, at most 4 concurrent. Exits: +4% bounce
target, −5% stop, or 24 candles, whichever comes first. No new entries
after candle 46 of the 72-candle scored window, and if almost no dip has
qualified by candle 36, small 10% probes in the strongest 12h names keep
the entry participating. See [STRATEGY.md](STRATEGY.md) for the edge
hypothesis and validation numbers.

## Run

The grader runs `node main.ts` (Node 22.18+); the bot speaks the
bars-replay line protocol on stdin/stdout via the vendored shim in
`vendor/makefun-bars.ts`. No network, no randomness, no environment reads.

## License

MIT — see [LICENSE](LICENSE).

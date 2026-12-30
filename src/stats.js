// Chess.com PubAPI monthly archives. Standard games only. Clocks are centiseconds.
function chessComReport(game, account) {
  const sides = [game.white, game.black];
  const names = sides.map(p => p?.username?.toLowerCase());
  const localSlot = names.indexOf(account);
  const speed = { bullet: 1, blitz: 2, rapid: 3 }[game.time_class];
  const key = /^https:\/\/www\.chess\.com\/game\/live\/([1-9]\d{0,19})\/?$/.exec(game.url);
  if (!key || !Number.isInteger(speed) || game.rules !== "chess" || !account || localSlot < 0 ||
      names[0] === names[1] || names.some(n => !n || !/^[a-z0-9_-]{1,32}$/.test(n)) ||
      typeof game.pgn !== "string" || game.pgn.length > 500000) return null;
  const pgn = game.pgn;
  const tag = name => pgn.match(new RegExp('^\\[' + name + ' "([^"]+)"\\]', 'm'))?.[1];
  const start = Date.parse(tag("UTCDate")?.replaceAll(".", "-") + "T" + tag("UTCTime") + "Z");
  const end = game.end_time * 1000;
  const durationMs = end - start;
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0 || durationMs > 86400000 ||
      (tag("FEN") && tag("FEN") !== rules.DEFAULT_POSITION)) return null;
  const result = tag("Result");
  const winner = ["1-0", "0-1"].indexOf(result);
  let termination;
  if (winner < 0) {
    if (result !== "1/2-1/2") return null;
    termination = sides.some(p => p.result === "stalemate") ? 2 :
      sides.some(p => p.result === "timevsinsufficient") ? 3 : 4;
  } else {
    if (sides[winner].result !== "win") return null;
    termination = { checkmated: 0, resigned: 1, timeout: 3, lose: 1 }[sides[1-winner].result];
    if (!Number.isInteger(termination)) return null;
  }
  const text = pgn.replace(/^\[.*\]\s*$/gm, "").trim();
  if (!text.endsWith(result)) return null;
  const moves = text.slice(0, -result.length).replace(/\{[^}]*\}/g, " ")
    .replace(/\d+\.(?:\.\.)?/g, " ").trim().split(/\s+/);
  if (moves.length > 10000 || moves.join(" ").length > 32000 ||
      !moves.every(m => /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/.test(m))) return null;
  const chessScore = { san: moves.join(" ") };
  const clocks = Array.from(text.matchAll(/\[%clk (\d+):(\d\d):(\d\d(?:\.\d+)?)\]/g),
    m => Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 100));
  if (clocks.length === moves.length) chessScore.clocks = clocks;
  const control = /^(\d+)(?:\+(\d+))?$/.exec(game.time_control);
  if (control) Object.assign(chessScore, { initial: +control[1], increment: +(control[2] || 0) });
  return {
    gameKey: "chesscom:" + key[1], mode: "chesscom", localSlot, durationMs,
    startedUtc: new Date(start).toISOString(), endedUtc: new Date(end).toISOString(),
    dimensions: { speed, variant: 0, rated: game.rated === true ? 1 : 0, termination },
    players: names.map((name, slot) => ({
      slot, identity: "chesscom:" + name, ...(slot !== localSlot && { handle: name }),
      outcome: winner < 0 ? "draw" : winner === slot ? "win" : "loss",
      dimensions: { color: slot }, metrics: { moves: Math.floor((moves.length + 1 - slot) / 2) },
      final: Number.isInteger(sides[slot].rating) ? { rating: sides[slot].rating } : {}
    })),
    chessScore, finish: {}, events: [], pairs: [], partial: false
  };
}

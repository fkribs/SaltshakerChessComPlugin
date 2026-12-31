function placement(pieces) {
  const ranks = [];
  for (let rank = 8; rank; rank--) {
    let row = "";
    for (const file of "abcdefgh") {
      const p = pieces[file + rank];
      row += !p ? "." : p[0] === "w" ? p[1].toUpperCase() : p[1];
    }
    ranks.push(row.replace(/\.+/g, dots => dots.length));
  }
  return ranks.join("/");
}

const position = game => game.fen().split(" ")[0];

function tracker(publish) {
  let game = new rules.Chess();
  let history = [], previous, last;
  function observe({ pieces, moves }) {
    const target = placement(pieces);
    const key = target + ":" + moves.join(" ");
    if (key === last) return;
    last = key;

    // Replay only the new suffix. A history cursor or stale list must not
    // generate a move until the rendered pieces agree with the main line.
    if (moves.length) {
      if (moves.length <= history.length || !history.every((m, i) => m === moves[i])) return;
      const pending = [];
      try {
        for (const san of moves.slice(history.length))
          pending.push(game.move(san, { strict: true }));
        if (position(game) === target) {
          history = moves.slice();
          previous = pieces;
          pending.forEach(publish);
          return;
        }
      } catch { /* An incomplete notation update can arrive before the board. */ }
      for (const _ of pending) game.undo();
      return;
    }

    if (position(game) === target) { previous = pieces; return; }
    // A mid-game attachment without notation has no reliable turn or
    // castling rights. Keep it separate from the full replay.
    if (!previous) { previous = pieces; return; }
    const known = placement(previous) === position(game);
    const destinations = Object.keys(pieces).filter(sq => pieces[sq] !== previous[sq]);
    for (const to of destinations) {
      const [color, type] = pieces[to];
      if (destinations.length > 1 && type !== "k") continue;
      for (const from of Object.keys(previous)) {
        if (pieces[from] || previous[from][0] !== color) continue;
        const piece = previous[from][1];
        const promotion = piece === "p" && type !== "p" ? type : undefined;
        if (!promotion && piece !== type) continue;
        let board = game, move;
        try {
          if (!known) {
            const castle = piece === "k" && destinations.length === 2;
            const rights = castle ? (to[0] === "g" ? "K" : "Q") : "-";
            const ep = piece === "p" && !previous[to] && from[0] !== to[0] ? to : "-";
            board = new rules.Chess([placement(previous), color,
              color === "w" ? rights : rights.toLowerCase(), ep, 0, 1].join(" "));
          }
          move = board.move({ from, to, promotion });
        } catch { continue; }
        if (position(board) !== target) { board.undo(); continue; }
        if (known) history.push(move.san);
        previous = pieces;
        publish(move);
        return;
      }
    }
    // Do not invent intervening moves when several plies were missed.
    previous = pieces;
  }

  // Only a legal line from the initial position can drive odds. Inferred
  // mid-game moves can still update the window title without opening bets.
  const update = snapshot => {
    update.outcome = undefined;
    observe(snapshot);
    const { pieces, moves } = snapshot;
    if (placement(pieces) !== position(game)) return null;
    if (moves.length && (moves.length !== history.length || moves.some((m,i) => history[i] !== m))) return null;
    // Use the full replay, independent of the 40-ply spectator betting limit.
    if (game.isCheckmate()) update.outcome = game.turn() === "w" ? "black" : "white";
    else if (game.isStalemate() || game.isInsufficientMaterial()) update.outcome = "draw";
    return history.slice(0, 40).join(" ");
  };
  return update;
}

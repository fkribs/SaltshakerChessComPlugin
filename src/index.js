module.exports = {
  tracker, readGame: chessComReport,
  async onInit(api) {
    let hangupOnGameEnd = false;
    try {
      hangupOnGameEnd = (await api.settings?.get?.("hangupOnGameEnd", false)) === true;
    } catch { api.log("Could not read hangupOnGameEnd, using false"); }
    const unsubscribeSetting = api.settings?.onChange?.(({ key, value }) => {
      if (key === "hangupOnGameEnd") hangupOnGameEnd = value === true;
    });
    const { browser, readChessComBoard } = api.host;
    if (!readChessComBoard || !api.stats?.registerChessCom) throw Error("Chess.com requires Saltshaker 3.20.7 or newer.");
    const observe = api.stats.registerChessCom(chessComReport);
    const events = ["WindowClosed", "Navigated"];
    let active = true, generation = 0, timer, id, update;
    let route, current, misses = 0, retry = 0;
    function leave() {
      if (current) api.sendEvent("disconnect", current.room, current.seat);
      current = undefined;
      retry = 0;
    }
    let broadcast, lastLine, refreshAt, pendingResult;
    function publish(kind, moves = lastLine, outcome) {
      if (!broadcast) return;
      api.sendEvent("gameEvent", { schemaVersion: 1, gameId: broadcast, kind, moves, ...(outcome ? { outcome } : {}) });
      lastLine = moves;
      refreshAt = Date.now() + 4000;
      if (kind === "ended" || kind === "detached") broadcast = undefined;
    }
    function endGame(moves, outcome) {
      // The clock can stop before the result dialog renders.
      if (broadcast) pendingResult = outcome ? undefined : broadcast;
      else if (outcome && pendingResult) {
        broadcast = pendingResult;
        pendingResult = undefined;
      }
      publish("ended", moves ?? lastLine, outcome);
      if (hangupOnGameEnd) leave();
    }
    function match(next, moves) {
      if (!next) return endGame(moves);
      const key = "chesscom:" + next.id + ":" + next.white + ":" + next.black;
      if (next.white && next.black && broadcast !== key) {
        publish("detached");
        pendingResult = undefined;
        broadcast = key;
        publish("started", moves);
      } else if (broadcast && (lastLine !== moves || Date.now() >= refreshAt)) {
        publish("updated", moves);
      }
      if (current?.room !== next.room || current.seat !== next.seat) {
        leave();
        current = next;
        api.sendEvent("connect", next.room, next.seat);
      }
      // The host checks the local profile again before queuing a public result.
      // Recheck while playing so turning recording on mid-game also works.
      if (Date.now() >= retry) {
        retry = Date.now() + 5000;
        void observe({ id: next.id, status: "started", createdAt: Date.now(), players: {
          white: { user: { id: next.white } }, black: { user: { id: next.black } }
        } });
      }
    }
    function reset({ url }) {
      const path = new URL(url).pathname;
      if (path === route) return;
      route = path;
      endGame();
      pendingResult = undefined;
      generation++;
      id = update = undefined;
    }
    async function poll() {
      const start = generation;
      try {
        const board = await readChessComBoard();
        if (!active || start !== generation) return;
        if (!board) { if (++misses >= 8) endGame(); return; }
        misses = 0;
        if (id !== undefined && id !== board.id) endGame();
        if (id !== board.id) {
          pendingResult = undefined;
          id = board.id;
          update = tracker(move => {
            const uci = move.from + move.to + (move.promotion || "");
            api.log("[Chess.com]", move.color, move.piece, uci, move.san);
            api.host.showChessComMove(uci);
          });
        }
        const moves = update(board);
        if (board.match && !update.outcome) match(board.match, moves);
        else endGame(moves, update.outcome || board.outcome);
      } catch (error) {
        if (++misses >= 8) endGame();
        if (active) api.log("[Chess.com] Board unavailable", error.message);
      } finally {
        if (active) timer = setTimeout(poll, 350);
      }
    }
    api.on("browser:Navigated", reset);
    api.on("browser:WindowClosed", () => { publish("detached"); leave(); active = false; clearTimeout(timer); api.stop(); });
    this.onDispose = async () => {
      unsubscribeSetting?.();
      leave();
      active = false;
      clearTimeout(timer);
      await browser.unsubscribe({ events });
      browser.closeWindow();
    };
    await browser.subscribe({ events });
    await browser.openWindow({ url: "https://www.chess.com/play/online", title: "Chess.com - Saltshaker", height: 900 });
    if (active) void poll();
  }
};

module.exports = {
  tracker,
  async onInit(api) {
    const { browser, readChessComBoard } = api.host;
    if (!readChessComBoard) throw Error("Chess.com requires Saltshaker 3.20.6 or newer.");
    const events = ["WindowClosed", "Navigated"];
    let active = true, generation = 0, timer, id, update;
    let route;
    function reset({ url }) {
      const path = new URL(url).pathname;
      if (path === route) return;
      route = path;
      generation++;
      id = update = undefined;
    }
    async function poll() {
      const start = generation;
      try {
        const board = await readChessComBoard();
        if (!active || start !== generation || !board) return;
        if (id !== board.id) {
          id = board.id;
          update = tracker(move => {
            const uci = move.from + move.to + (move.promotion || "");
            api.log("[Chess.com]", move.color, move.piece, uci, move.san);
            api.host.showChessComMove(uci);
          });
        }
        update(board);
      } catch (error) {
        if (active) api.log("[Chess.com] Board unavailable", error.message);
      } finally {
        if (active) timer = setTimeout(poll, 350);
      }
    }
    api.on("browser:Navigated", reset);
    api.on("browser:WindowClosed", () => { active = false; clearTimeout(timer); api.stop(); });
    this.onDispose = async () => {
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

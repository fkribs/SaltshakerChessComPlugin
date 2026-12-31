const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Chess } = require("chess.js");
const plugin = require("../dist");

function snapshot(game, list = true) {
  return { id: "game/live/12", moves: list ? game.history() : [],
    pieces: Object.fromEntries(game.board().flat().filter(Boolean).map(p => [p.square, p.color + p.type])) };
}

test("detects checkmate and stalemate from a matching replay without a dialog", () => {
  for (const [line, expected] of [
    ["f3 e5 g4 Qh4#", "black"],
    ["e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#", "white"],
    ["e3 a5 Qh5 Ra6 Qxa5 h5 Qxc7 Rah6 h4 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6", "draw"]
  ]) {
    const game = new Chess();
    const update = plugin.tracker(() => {});
    for (const move of line.split(" ")) game.move(move);
    update(snapshot(game));
    assert.equal(update.outcome, expected);
    update(snapshot(new Chess()));
    assert.equal(update.outcome, undefined);
  }
});

for (const list of [true, false]) {
  test("castling, captures, en passant and promotions, list=" + list, () => {
    for (const line of ["e4 e5 Nf3 Nc6 Bc4 Nf6 O-O", "e4 a6 e5 d5 exd6", "a4 h5 a5 h4 a6 h3 axb7 hxg2 bxa8=N"]) {
      const game = new Chess(), found = [], expected = [];
      const update = plugin.tracker(m => found.push(m.lan));
      update(snapshot(game, list));
      for (const san of line.split(" ")) {
        expected.push(game.move(san).lan);
        update(snapshot(game, list));
        update(snapshot(game, list));
      }
      assert.deepEqual(found, expected);
    }
  });
}

test("recover skipped plies only when notation agrees, ignore rewinds", () => {
  const game = new Chess(), found = [];
  const update = plugin.tracker(m => found.push(m.san));
  game.move("e4");
  const early = snapshot(game);
  game.move("e5"); game.move("Nf3");
  update({ ...snapshot(game), moves: ["e4", "bad"] });
  update({ ...snapshot(game), pieces: early.pieces });
  assert.deepEqual(found, []);
  update(snapshot(game));
  update(early);
  update(snapshot(game));
  assert.deepEqual(found, ["e4","e5","Nf3"]);
});

test("price only a legal main line matching the rendered placement", () => {
  const game = new Chess();
  const update = plugin.tracker(()=>{});
  assert.equal(update(snapshot(game)), "");
  game.move("e4");
  assert.equal(update(snapshot(game,false)), "e4");
  const stale = snapshot(game);
  game.move("e5");
  assert.equal(update({...stale,moves:game.history()}), null);
  assert.equal(update(snapshot(game)), "e4 e5");
  assert.equal(plugin.tracker(()=>{})(snapshot(game,false)), null);
  for (const m of "Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1 Bd7 Nc3 O-O-O Be3 b6 a4 a5 Nd5 Bc6 c4 Ne7 Rd2 Ng6 Rad1 Ne5 Nb4 Rxd2 Rxd2 cxb4 c5 bxc5 Nxc5 Bxc5 Bxc5".split(" ")) game.move(m);
  assert.equal(update(snapshot(game)),game.history().slice(0,40).join(" "));
});

test("attach mid-game with no list", () => {
  const game = new Chess(), found = [];
  const update = plugin.tracker(m => found.push(m.lan));
  game.move("d4"); game.move("d5");
  update(snapshot(game,false));
  game.move("Nc3");
  update(snapshot(game,false));
  assert.deepEqual(found, ["b1c3"]);
});

test("resume tracking after missing two plies without notation", () => {
  const game = new Chess(), found = [];
  const update = plugin.tracker(m => found.push(m.lan));
  update(snapshot(game,false));
  game.move("e4"); game.move("c5");
  update(snapshot(game,false));
  game.move("Nf3");
  update(snapshot(game,false));
  assert.deepEqual(found, ["g1f3"]);
});

test("VM lifecycle, stale reads and window close", async () => {
  const context = {module:{},clearTimeout,setTimeout};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("dist/index.js","utf8"),context);
  const plugin = context.module.exports, handlers = {}, seen = [];
  let resolve;
  const pending = new Promise(done => resolve = done);
  const browser = {subscribe(){},unsubscribe(){},openWindow(){},closeWindow(){}};
  await plugin.onInit({stats:{registerChessCom:()=>()=>{}},host:{browser, readChessComBoard:()=>pending, showChessComMove:m=>seen.push(m)},
    log(){},on:(key,fn)=>handlers[key]=fn,stop:()=>seen.push("stop")});
  handlers["browser:WindowClosed"]();
  const game = new Chess(); game.move("e4");
  resolve(snapshot(game));
  await pending;
  await plugin.onDispose();
  assert.deepEqual(seen,["stop"]);
});

test("hold voice by default, switch rooms, and respect live hang-up changes", async () => {
  let tick, changed, match;
  const calls = [], games = [], handlers = {};
  const context = {module:{},URL,clearTimeout(){},setTimeout(fn){ tick=fn; }};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("dist/index.js","utf8"),context);
  const instance = context.module.exports;
  const board = snapshot(new Chess());
  match = {id:"12",room:"first",seat:"white",white:"alice",black:"bob"};
  await instance.onInit({
    settings:{get:(_,fallback)=>fallback,onChange(fn){ changed=fn; }},
    stats:{registerChessCom:()=>()=>{}},
    host:{browser:{subscribe(){},unsubscribe(){},openWindow(){},closeWindow(){}},readChessComBoard:()=>({...board,match})},
    sendEvent:(...args)=>args[0]==="gameEvent" ? games.push([args[1].kind,args[1].gameId]) : calls.push(args), log(){},on:(key,fn)=>handlers[key]=fn,stop(){}
  });
  match = null;
  await tick();
  handlers["browser:Navigated"]({url:"https://www.chess.com/play/online"});
  assert.deepEqual(calls,[["connect","first","white"]]);
  assert.deepEqual(games,[["started","chesscom:12:alice:bob"],["ended","chesscom:12:alice:bob"]]);
  match = {id:"13",room:"second",seat:"black"};
  await tick();
  assert.deepEqual(calls.slice(1),[["disconnect","first","white"],["connect","second","black"]]);
  changed({key:"hangupOnGameEnd",value:true});
  match = null;
  await tick();
  assert.deepEqual(calls[3],["disconnect","second","black"]);
  await instance.onDispose();
  assert.equal(calls.length,4);
});

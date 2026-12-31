const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Chess } = require("chess.js");
const plugin = require("../dist");

function snapshot(game, list = true) {
  return { id: "game/live/12", moves: list ? game.history() : [],
    pieces: Object.fromEntries(game.board().flat().filter(Boolean).map(p => [p.square, p.color + p.type])) };
}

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
  const calls = [], handlers = {};
  const context = {module:{},URL,clearTimeout(){},setTimeout(fn){ tick=fn; }};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("dist/index.js","utf8"),context);
  const instance = context.module.exports;
  const board = snapshot(new Chess());
  match = {id:"12",room:"first",seat:"white"};
  await instance.onInit({
    settings:{get:(_,fallback)=>fallback,onChange(fn){ changed=fn; }},
    stats:{registerChessCom:()=>()=>{}},
    host:{browser:{subscribe(){},unsubscribe(){},openWindow(){},closeWindow(){}},readChessComBoard:()=>({...board,match})},
    sendEvent:(...args)=>calls.push(args), log(){},on:(key,fn)=>handlers[key]=fn,stop(){}
  });
  match = null;
  await tick();
  handlers["browser:Navigated"]({url:"https://www.chess.com/play/online"});
  assert.deepEqual(calls,[["connect","first","white"]]);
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

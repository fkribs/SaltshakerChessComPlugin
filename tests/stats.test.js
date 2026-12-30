const test = require("node:test");
const assert = require("node:assert/strict");
const { readGame } = require("../dist");
const game = {
  url:"https://www.chess.com/game/live/12345", time_class:"blitz", time_control:"180+2",
  rules:"chess", end_time: Date.parse("2026-12-30T12:03:00Z") / 1000, rated:true,
  white:{username:"Me",rating:1550,result:"win"}, black:{username:"Other",rating:1560,result:"resigned"},
  pgn:'[UTCDate "2026.12.30"]\n[UTCTime "12:00:00"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:03:00.1]} 1... e5 {[%clk 0:02:59]} 2. Nf3 {[%clk 0:02:55.9]} 1-0'
};
test("convert archive to shared schema with the correct seat and centisecond clocks", () => {
  const report = readGame(game,"other");
  assert.equal(report.gameKey,"chesscom:12345");
  assert.equal(report.durationMs,180000);
  assert.equal(report.localSlot,1);
  assert.deepEqual(report.dimensions,{speed:2,variant:0,rated:1,termination:1});
  assert.deepEqual(report.chessScore,{san:"e4 e5 Nf3",clocks:[18010,17900,17590],initial:180,increment:2});
  assert.deepEqual(report.players.map(p=>[p.identity,p.handle,p.metrics.moves,p.outcome]),
    [["chesscom:me","me",2,"win"],["chesscom:other",undefined,1,"loss"]]);
});
test("exclude spectators, daily, variants and incomplete games", () => {
  assert.equal(readGame(game,"viewer"),null);
  for (const invalid of [{time_class:"daily"},{rules:"chess960"},{pgn:""},{end_time:0},{url:"https://www.chess.com/game/daily/12345"}])
    assert.equal(readGame({...game,...invalid},"me"),null);
});
test("draw by stalemate", () => {
  const draw = {...game,pgn:game.pgn.replaceAll("1-0","1/2-1/2"),white:{username:"me",result:"stalemate"}};
  assert.equal(readGame(draw,"me").dimensions.termination,2);
});

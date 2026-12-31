# Saltshaker for Chess.com

Independent project. Saltshaker is not affiliated with or endorsed by Chess.com.

Install the development plugin on Saltshaker 3.20.7 or later. Sign in inside
the plugin window and open your standard live game. Closing the window stops
voice. Broadcast shares the entire window, including account pages.

## Match voice

Both opponents must run the plugin. The desktop checks the signed-in profile,
two player labels and running clock. The server pairs different Saltshaker
users claiming opposite seats with the same public game ID and ordered roster
fingerprint. No public API verifies the live roster. A modified client could
impersonate a player. No handles are registered by voice matching.
Spectators, guests, analysis boards and finished games do not request voice.
Calls stay open after the game by default. Enable **Hang up on game end**
in plugin settings to disconnect automatically. Stopping the plugin or joining
a different match always leaves the previous room.
Voice works with recording disabled. Do not give or request help during play.

## Money matches

Sign in through the Chess.com plugin on Saltshaker Desktop. In Money Matches,
choose Link Chess.com and confirm the detected account. The desktop checks
the signed-in username again on confirmation. Each player needs a separate
account. This relies on the desktop reporting the username honestly.
Start a standard bullet, blitz or rapid game together within 15 minutes of
acceptance. Rated and casual games qualify. Game start enables money match
labels on live broadcasts. The first clear result from either player's plugin
settles the match immediately, even without a broadcast. Draws return both
stakes. This trusts the reporting client. If the plugin misses the result,
Saltshaker checks the first qualifying game in the public archive.
If publication is delayed or events are missed, the server retries automatically
for up to six hours after the start deadline.
If the archive is unavailable at that point, the stakes go to review.

## Broadcast odds

Start the broadcast before play. The plugin reports game boundaries separately
from voice. While broadcasting, Saltshaker sends the game number and both
public usernames to the server to look up the completed game. The plugin
also reports the main line through move 20 when it matches the board.
Betting pauses when moves are unavailable or one side leads by at least
three material points. It reopens when the gap drops below three, then
locks permanently after Black's 20th move. The server checks the reported
line against Chess.com's official PGN before paying out. Draws, conflicting
histories, missing verification and bets after the recorded end refund.
Keep the broadcast open while the result is pending. Starting another game
or closing the broadcast can refund unresolved bets.

## Stats

In Chess settings enable recording for both sites. Chess.com results come
from the published monthly archives, which may lag live play. The desktop
retains a public username, game ID and retry information locally for up to
24 hours while waiting. It can finish after the window closes. Disabling
recording clears pending games. The signed-in profile is a local attribution
check, not proof of account ownership.

To backfill games, open the Chess.com plugin, sign in and choose Import
Chess.com games in Chess stats. Reopen the same plugin and account to resume.
The active plugin selects the import source. The site filter controls viewing
only. Live and imported records share a game key. Imported games remain private.
Reports include sealed player IDs, opponent name, rating, moves, clocks when
available, speed, rated status and result. Standard bullet, blitz and rapid
games up to 24 hours are supported. Offline engine review uses the existing
Lichess plugin worker. No engine or move suggestions run in this plugin.

## Development

Run npm ci, npm test and npm pack. The client and server use the local
SaltshakerPlugins development catalog in sibling working trees. To test
move observation play e4 e5 Nf3 on the analysis board. The desktop log
should show g1f3. The live match reader needs signed-in testing after DOM
changes. Run electron tests/chess-com-smoke.cjs in SaltshakerClient for an
offline fixture using the packaged build. Pass the path to a local npm pack archive as the final argument to test a release candidate.

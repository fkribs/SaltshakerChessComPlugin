# Saltshaker Chess.com

Open Chess.com from a development Saltshaker client (3.20.6 or newer).
To check the integration without playing anyone, visit https://www.chess.com/analysis
in the plugin window and play 1. e4 e5 2. Nf3. Look for g1f3 in the window
title and the color, piece, coordinates and SAN in the local desktop log.
Closing the window stops observation. Broadcast shares the whole window.

The chess-com plugin needs bridge:browser.window and chess-com:board.read.
The client reads one visible board in an isolated world every 350 ms.
It returns only the board identifier, pieces and standard notation. The plugin
replays main-line notation using chess.js and checks the resulting placement.
Without notation it verifies single moves against changed squares. Missed
intermediate moves cannot be recovered from a lone position. Rewinding
without notation or attaching mid-game can leave prior rights unknown.
Standard chess only. Site markup and routes may change.

No engine, suggestions, automated play, voice, wagering or stats upload.
Review Chess.com's rules before using third-party software in competitive play.

Run npm ci, npm test and npm pack. The development catalog uses the local
tarball under SaltshakerPlugins/plugins/chess-com and its manifest SHA-256.
The client and server must run from sibling working trees in development.

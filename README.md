# Sore Winner

Keep score for board and card games. There are two ways to do it:

- **Score pad**, for any game: enter each player's points round by round. The highest or the lowest total wins.
- **Photo scoring**, for TACTA: take a photo of the finished board and get each color's score. The app also rebuilds the board as movable cards, so you can correct it.

Everything runs on the phone; photos are never uploaded.

Unofficial. Not affiliated with or endorsed by the publisher of TACTA. The app must not show the game's logo, symbols or card artwork: colors are plain tiles, and rebuilt cards are simple diagrams ([components/cardPicture.ts](components/cardPicture.ts)).

## Run it

```bash
npm install
npx expo run:ios            # simulator
npx expo run:ios --device   # your iPhone (the simulator has no camera)
```

```bash
npm run check       # everything below
npm test            # accuracy tests (Node 24+)
npm run typecheck
npm run lint
```

## How photo scoring works

A scoring dot is the only thing on a card that is round, evenly white, and completely surrounded by the card's color. [lib/vision/detectDots.ts](lib/vision/detectDots.ts) looks for exactly that:

1. Compute whiteness, `min(R, G, B)`, for each pixel.
2. At several brightness cut-offs, group white pixels into blobs and keep the round, solid ones.
3. Sample a ring around each blob. One saturated color must fill it. This rejects outlines, deck symbols, the starting card and the table.
4. Reject blobs with an outline close by on every side. Those are the numbers in the middle of cards.
5. Drop blobs whose size does not match the rest, then name the color from its hue.

There is no trained model. The deck symbols are not used, because they are only a few pixels wide in a full-board photo.

## How the board is rebuilt

The **Board** tab shows the game as cards you can drag, turn, flip, swap, restack, add or delete. The score follows every change. [lib/recognize/recognize.ts](lib/recognize/recognize.ts) does the rebuilding, starting from the 18 card layouts in [lib/board/cards.ts](lib/board/cards.ts):

1. Find the number badge in the middle of each card. It always stays visible.
2. Fit a card outline around each badge. Well-fitted cards reveal the camera tilt, which then guides the difficult ones.
3. Compare each card with all 18 layouts, front and back, and use every card at most once per color.
4. Work out which card lies on top wherever two overlap, then ignore the covered parts and compare again.
5. Straighten the camera tilt, so all cards have the same size on screen.

Cards with a weak match are outlined in yellow. If the board's score differs from the dots counted in the photo, the app says so. A dropped card snaps onto a matching shape nearby ([lib/board/snap.ts](lib/board/snap.ts)).

Photos taken at a steep angle are the main weakness. The app measures the camera tilt and suggests a retake from straight above when it is too strong. The camera screen has a spirit level to avoid this in the first place.

## Saved games

Games are saved in the app's own folder on the phone ([lib/games/store.ts](lib/games/store.ts)), and each change is saved as it is made. A game's `type` says how it was scored:

- `pad` ([lib/games/pad.ts](lib/games/pad.ts)): player names and the points of each round.
- `tacta` ([lib/games/tacta.ts](lib/games/tacta.ts)): the photo, dots, cards and player names. The result is taken from the tab that was open last, Photo or Board.

[lib/games/game.ts](lib/games/game.ts) turns either into the same list of results, so past games and results work for both. To support another game, add a type there.

## Where things are

| Folder | Contents |
| --- | --- |
| `app` | Screens. `game/[id].tsx` is a photo-scored game and owns the edit history of both tabs; `pad/[id].tsx` is a score pad. |
| `components` | UI. `useZoomPan.ts` holds the gestures shared by the photo and the board. |
| `lib/vision` | Finding dots and naming colors. |
| `lib/recognize` | Finding cards. Start at `recognize.ts`, which runs the steps above in order. |
| `lib/board` | The card layouts, and the board as data: scoring, snapping and edits. |
| `lib/games` | Saved games, rankings and reports of wrong scores. |

Only `analyzePhoto.ts`, `shareFile.ts`, `theme.ts` and `games/store.ts` in `lib` need the phone. Everything else is plain TypeScript, so the tests run the code that ships.

## Privacy policy

The text is in [lib/privacy.ts](lib/privacy.ts), and the app shows it under **Privacy and support**. `npm run privacy` writes the same text to [docs/privacy.html](docs/privacy.html), the page to publish for the App Store. Update it whenever the app starts to store, ask for or send something new.

## Accuracy tests

`test/fixtures` holds a real three-player game, a close-up of all six colors, a full deck laid out card by card, and the rulebook's own scoring example. Each must score exactly, both as shot and with dim, warm, cool and uneven light. For the game, all 54 cards, the starting card and the position of every visible dot must also be right.

If a photo scores wrong, correct it in the app, then choose **Results → Report a wrong score** and send yourself the file. This turns it into a test:

```bash
npm run import-report -- ~/Downloads/score-report-123.json dim-kitchen
```

Reports contain the photo and the corrected score, but no player names. The tests compare photos on a computer; for speed on the phone, always measure a release build, since Hermes is many times slower than Node.

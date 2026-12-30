# TACTA Score

Take a photo of a finished TACTA board and get each color's score. The app also rebuilds the board as movable cards, so you can correct it. Everything runs on the phone; photos are never uploaded.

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

## How scoring works

A scoring dot is the only thing on a card that is round, evenly white, and completely surrounded by the card's color. [lib/vision/detectDots.ts](lib/vision/detectDots.ts) looks for exactly that:

1. Compute whiteness, `min(R, G, B)`, for each pixel.
2. At several brightness cut-offs, group white pixels into blobs and keep the round, solid ones.
3. Sample a ring around each blob. One saturated color must fill it. This rejects outlines, deck symbols, the starting card and the table.
4. Reject blobs with an outline close by on every side. Those are the numbers in the middle of cards.
5. Drop blobs whose size does not match the rest, then name the color from its hue.

There is no trained model. The deck symbols are not used for detection because they are only a few pixels wide in a full-board photo; the app shows them next to each score instead.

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

Every photo becomes a saved game, with its picture, dots, cards and player names, in the app's own folder on the phone ([lib/games/store.ts](lib/games/store.ts)). Each correction is saved as it is made. The result is taken from the tab that was open last, Photo or Board.

## Where things are

| Folder | Contents |
| --- | --- |
| `app` | Screens. `game/[id].tsx` owns the edit history of both tabs. |
| `components` | UI. `useZoomPan.ts` holds the gestures shared by the photo and the board. |
| `lib/vision` | Finding dots and naming colors. |
| `lib/recognize` | Finding cards. Start at `recognize.ts`, which runs the steps above in order. |
| `lib/board` | The card layouts, and the board as data: scoring, snapping and edits. |
| `lib/games` | Saved games, rankings and reports of wrong scores. |

Only `analyzePhoto.ts`, `shareFile.ts`, `theme.ts` and `games/store.ts` in `lib` need the phone. Everything else is plain TypeScript, so the tests run the code that ships.

## Accuracy tests

`test/fixtures` holds a real three-player game, a close-up of all six colors, a full deck laid out card by card, and the rulebook's own scoring example. Each must score exactly, both as shot and with dim, warm, cool and uneven light. For the game, all 54 cards, the starting card and the position of every visible dot must also be right.

If a photo scores wrong, correct it in the app, then choose **Results → Report a wrong score** and send yourself the file. This turns it into a test:

```bash
npm run import-report -- ~/Downloads/tacta-report-123.json dim-kitchen
```

Reports contain the photo and the corrected score, but no player names. The tests compare photos on a computer; for speed on the phone, always measure a release build, since Hermes is many times slower than Node.

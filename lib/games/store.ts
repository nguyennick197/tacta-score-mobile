import { Directory, File, Paths } from 'expo-file-system';

import { parseGame, renamePlayer, type Game } from './game.ts';
import type { PadGame } from './pad.ts';
import type { TactaGame } from './tacta.ts';

type Change<G extends Game> = Partial<Omit<G, 'id' | 'version' | 'type'>>;

/**
 * Saved games, one folder each with a JSON file and, if there is one, the photo.
 * Only names are stored, never full paths: iOS moves the app's folder on every
 * update.
 */
const ROOT = new Directory(Paths.document, 'games');

const folderOf = (id: string) => new Directory(ROOT, id);
const dataOf = (id: string) => new File(folderOf(id), 'game.json');
const photoOf = (id: string) => new File(folderOf(id), 'photo.jpg');

export const photoUri = (id: string): string => photoOf(id).uri;

/** Saves a new game and takes over its photo file, if it has one. */
export function createGame(game: Game, photo?: string) {
  folderOf(game.id).create({ intermediates: true });
  if (photo) new File(photo).move(photoOf(game.id));
  dataOf(game.id).write(JSON.stringify(game));
}

export function loadGame(id: string): Game | null {
  const file = dataOf(id);
  return file.exists ? parseGame(file.textSync()) : null;
}

/**
 * Changes only the given fields, on top of what is saved now: the game and its
 * results are separate screens that each save their own part.
 */
export function updateGame(id: string, change: Change<TactaGame> | Change<PadGame>) {
  const game = loadGame(id);
  if (game) dataOf(id).write(JSON.stringify({ ...game, ...change }));
}

export function savePlayerName(id: string, key: string, name: string) {
  const game = loadGame(id);
  if (game) dataOf(id).write(JSON.stringify(renamePlayer(game, key, name)));
}

/** Newest first. Folders without a readable game are left out. */
export function listGames(): Game[] {
  if (!ROOT.exists) return [];
  return ROOT.list()
    .flatMap((entry) => (entry instanceof Directory ? (loadGame(entry.name) ?? []) : []))
    .sort((a, b) => b.playedAt - a.playedAt);
}

export function deleteGame(id: string) {
  const folder = folderOf(id);
  if (folder.exists) folder.delete();
}

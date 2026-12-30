import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/Button';
import { Status } from '@/components/Status';
import { analyzePhoto } from '@/lib/analyzePhoto';
import { errorMessage } from '@/lib/errorMessage';
import { playersForRematch, type TactaGame } from '@/lib/games/tacta';
import { createGame, listGames } from '@/lib/games/store';

/** Turns a photo into a saved game. */
async function importPhoto(uri: string, isCancelled: () => boolean): Promise<string | null> {
  const {
    photo: { uri: photoFile, ...photo },
    dots,
  } = await analyzePhoto(uri);
  if (isCancelled()) return null;
  const now = Date.now();
  const game: TactaGame = {
    version: 2,
    type: 'tacta',
    id: String(now),
    playedAt: now,
    photo,
    dots,
    board: null,
    dotsEdited: false,
    boardEdited: false,
    counted: 'photo',
    players: {},
  };
  const last = listGames().find((g) => g.type === 'tacta');
  createGame({ ...game, players: playersForRematch(game, last) }, photoFile);
  return game.id;
}

export default function Scan() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    importPhoto(uri, () => !live).then(
      // Replaces this screen, so that going back does not scan again.
      (id) => id && router.replace({ pathname: '/game/[id]', params: { id } }),
      (e) => live && setError(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, [uri]);

  if (!error) return <Status busy text="Counting dots…" />;
  return (
    <Status text={error}>
      <Button title="Try another photo" onPress={() => router.back()} />
    </Status>
  );
}

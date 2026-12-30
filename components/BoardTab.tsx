import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BoardEditor } from '@/components/BoardEditor';
import { CardPicker } from '@/components/CardPicker';
import { ScoreRow } from '@/components/ScoreRow';
import { ToolButton } from '@/components/ToolButton';
import type { Analysis } from '@/lib/analyzePhoto';
import { duplicateKeys, scoreBoard, type Board, type PlacedCard } from '@/lib/board/layout';
import { snapCard } from '@/lib/board/snap';
import { CARD, panel, theme } from '@/lib/theme';
import { TACTA_COLORS, type TactaColor } from '@/lib/vision/colors';

interface Props {
  photo: Analysis;
  /** The photo was taken at an angle. */
  steep: boolean;
  /** Score counted from the photo, to cross-check the rebuilt board. */
  photoScores: Record<TactaColor, number>;
  history: Board[];
  setHistory: (history: Board[]) => void;
}

/** The game rebuilt as movable cards; the score follows every change. */
export function BoardTab({ photo, steep, photoScores, history, setHistory }: Props) {
  const board = history[history.length - 1];
  const [selected, setSelected] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [picking, setPicking] = useState<'add' | 'change' | null>(null);

  const index = board.cards.findIndex((c) => c.key === selected);
  const card = index < 0 ? null : board.cards[index];
  const scores = scoreBoard(board);

  const save = (cards: PlacedCard[]) => {
    setHistory([...history, { ...board, cards }]);
    Haptics.selectionAsync().catch(() => {});
  };
  const edit = (change: Partial<PlacedCard>, snap = false) => {
    if (!card) return;
    const next = { ...card, ...change, unsure: false };
    const cards = board.cards.map((c) => (c === card ? next : c));
    const snapped = snap ? snapCard({ ...board, cards }, card.key) : null;
    save(snapped ? cards.map((c) => (c === next ? snapped : c)) : cards);
  };
  const restack = (toTop: boolean) => {
    if (!card) return;
    const rest = board.cards.filter((c) => c !== card);
    save(toTop ? [...rest, card] : [card, ...rest]);
  };
  const pick = (cardId: string, color: TactaColor) => {
    if (picking === 'change') edit({ cardId, color });
    else {
      const key = `added-${Date.now()}`;
      const x = photo.width / 2;
      const y = photo.height / 2;
      save([...board.cards, { key, cardId, color, flipped: false, x, y, angle: 0 }]);
      setSelected(key);
    }
    setPicking(null);
  };

  const { text, warn } = hint(board, card, steep && history.length === 1, history.length === 1 ? photoScores : null, scores);
  return (
    <>
      <BoardEditor
        board={board}
        photo={photo}
        showPhoto={showPhoto}
        selected={selected}
        onSelect={setSelected}
        onMove={(key, x, y) => key === selected && edit({ x, y }, true)}
      />
      <View style={panel.box}>
        <Text style={[panel.hint, styles.hint, warn && { color: theme.warn }]}>{text}</Text>
        <ScoreRow scores={scores} />
        {card ? (
          <>
            <View style={styles.tools}>
              <ToolButton title="Turn" onPress={() => edit({ angle: card.angle + Math.PI / 4 }, true)} />
              <ToolButton title="Flip" disabled={!card.color} onPress={() => edit({ flipped: !card.flipped })} />
              <ToolButton title="Change" disabled={!card.color} onPress={() => setPicking('change')} />
              <ToolButton
                title="Delete"
                onPress={() => {
                  save(board.cards.filter((c) => c !== card));
                  setSelected(null);
                }}
              />
            </View>
            <View style={styles.tools}>
              <ToolButton title="To top" disabled={index === board.cards.length - 1} onPress={() => restack(true)} />
              <ToolButton title="To bottom" disabled={index === 0} onPress={() => restack(false)} />
              <ToolButton title="Undo" disabled={history.length < 2} onPress={() => setHistory(history.slice(0, -1))} />
              <ToolButton title="Done" onPress={() => setSelected(null)} />
            </View>
          </>
        ) : (
          <>
            <View style={styles.tools}>
              <ToolButton title="Add card" onPress={() => setPicking('add')} />
              <ToolButton title="Show photo" active={showPhoto} onPress={() => setShowPhoto(!showPhoto)} />
            </View>
            <View style={styles.tools}>
              <ToolButton title="Undo" disabled={history.length < 2} onPress={() => setHistory(history.slice(0, -1))} />
            </View>
          </>
        )}
      </View>
      {picking && (
        <CardPicker
          title={picking === 'add' ? 'Add a card' : 'Change card'}
          initialColor={(picking === 'change' && card?.color) || 'blue'}
          used={new Set(board.cards.map((c) => `${c.color}/${c.cardId}`))}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

function hint(
  board: Board,
  card: PlacedCard | null,
  steep: boolean,
  photoScores: Record<TactaColor, number> | null,
  scores: Record<TactaColor, number>,
): { text: string; warn: boolean } {
  if (card) return { text: 'Drag the card to move it. It snaps onto matching shapes.', warn: false };
  if (board.cards.length === 0)
    return { text: 'No cards recognized. Try a sharper photo taken from straight above.', warn: true };
  if (steep)
    return { text: 'Taken at a steep angle, so cards may be wrong. For the best result, retake it from straight above.', warn: true };
  const duplicates = duplicateKeys(board);
  const doubtful = board.cards.filter((c) => c.unsure || duplicates.has(c.key)).length;
  const differing = photoScores ? TACTA_COLORS.filter((c) => photoScores[c] !== scores[c]) : [];
  if (photoScores && differing.length > 0) {
    const list = differing.map((c) => `${CARD[c].name} ${photoScores[c]}`).join(', ');
    return { text: `The photo count differs (${list}). Compare the cards with the photo.`, warn: true };
  }
  if (doubtful > 0)
    return { text: `Check the ${doubtful === 1 ? 'card' : `${doubtful} cards`} outlined in yellow.`, warn: true };
  return { text: 'Tap a card to move, turn, flip or replace it.', warn: false };
}

const styles = StyleSheet.create({
  // Room for two lines and always two rows of buttons: the panel must not change
  // height, or the board would shift under the finger when a card is selected.
  hint: { minHeight: 38 },
  tools: { flexDirection: 'row', gap: 8 },
});

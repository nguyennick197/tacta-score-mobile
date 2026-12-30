import { useRef, useState } from 'react';

import { BoardEditor, type BoardEditorHandle } from '@/components/BoardEditor';
import { CardPicker } from '@/components/CardPicker';
import { Panel, ToolRow, type Hint } from '@/components/Panel';
import { ScoreRow } from '@/components/ScoreRow';
import { ToolButton } from '@/components/ToolButton';
import type { Photo } from '@/lib/games/tacta';
import { addCard, changeCard, confirmCard, removeCard, restackCard, usedCards } from '@/lib/board/edit';
import { doubtfulCards, nextDoubtful, scoreBoard, type Board, type PlacedCard } from '@/lib/board/layout';
import { CARD } from '@/lib/theme';
import { TACTA_COLORS, type Scores, type TactaColor } from '@/lib/vision/colors';

const EIGHTH_TURN = Math.PI / 4;

interface Props {
  photo: Photo;
  /** The photo was taken at an angle. */
  steep: boolean;
  /** Score counted from the photo, to cross-check the rebuilt board. */
  photoScores: Scores;
  board: Board;
  /** The user has changed something, so the cross-check no longer applies. */
  edited: boolean;
  canUndo: boolean;
  onEdit: (change: (board: Board) => Board) => void;
  onUndo: () => void;
}

/** The game rebuilt as movable cards; the score follows every change. */
export function BoardTab({ photo, steep, photoScores, board, edited, canUndo, onEdit, onUndo }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [picking, setPicking] = useState<'add' | 'change' | null>(null);

  const index = board.cards.findIndex((c) => c.key === selected);
  const card = index < 0 ? null : board.cards[index];
  const scores = scoreBoard(board);
  const doubtful = doubtfulCards(board);
  const inDoubt = card !== null && doubtful.includes(card);
  const editor = useRef<BoardEditorHandle>(null);

  const showNext = () => {
    const next = nextDoubtful(board, selected);
    setSelected(next?.key ?? null);
    if (next) editor.current?.showCard(next);
  };
  const confirm = () => {
    if (card?.unsure) onEdit((b) => confirmCard(b, card.key));
    showNext();
  };

  const edit = (change: Partial<PlacedCard>, snap = false) => {
    if (card) onEdit((b) => changeCard(b, card.key, change, snap));
  };
  const pick = (cardId: string, color: TactaColor) => {
    if (picking === 'change') edit({ cardId, color });
    else {
      const key = `added-${Date.now()}`;
      const middle = { x: photo.width / 2, y: photo.height / 2 };
      onEdit((b) => addCard(b, { key, cardId, color, flipped: false, angle: 0, ...middle }));
      setSelected(key);
    }
    setPicking(null);
  };

  const hint = card
    ? hintForCard(card, inDoubt)
    : hintFor(board, scores, doubtful.length, edited ? null : { steep, scores: photoScores });
  const undoButton = <ToolButton title="Undo" disabled={!canUndo} onPress={onUndo} />;
  return (
    <>
      <BoardEditor
        ref={editor}
        board={board}
        photo={photo}
        showPhoto={showPhoto}
        selected={selected}
        onSelect={setSelected}
        onMove={(key, x, y) => onEdit((b) => changeCard(b, key, { x, y }, true))}
      />
      <Panel hint={hint}>
        <ScoreRow scores={scores} />
        {/* Both states have two rows of buttons, so that the panel keeps its height. */}
        {card ? (
          <>
            <ToolRow>
              <ToolButton title="Turn" onPress={() => edit({ angle: card.angle + EIGHTH_TURN }, true)} />
              <ToolButton title="Flip" disabled={!card.color} onPress={() => edit({ flipped: !card.flipped })} />
              <ToolButton title="Change" disabled={!card.color} onPress={() => setPicking('change')} />
              <ToolButton
                title="Delete"
                onPress={() => {
                  onEdit((b) => removeCard(b, card.key));
                  setSelected(null);
                }}
              />
            </ToolRow>
            <ToolRow>
              <ToolButton
                title="To top"
                disabled={index === board.cards.length - 1}
                onPress={() => onEdit((b) => restackCard(b, card.key, 'top'))}
              />
              <ToolButton
                title="To bottom"
                disabled={index === 0}
                onPress={() => onEdit((b) => restackCard(b, card.key, 'bottom'))}
              />
              {undoButton}
              {inDoubt ? (
                <ToolButton title={card.unsure ? 'Correct' : 'Next'} onPress={confirm} />
              ) : (
                <ToolButton title="Done" onPress={() => setSelected(null)} />
              )}
            </ToolRow>
          </>
        ) : (
          <>
            <ToolRow>
              <ToolButton title="Add card" onPress={() => setPicking('add')} />
              <ToolButton title="Show photo" active={showPhoto} onPress={() => setShowPhoto(!showPhoto)} />
            </ToolRow>
            <ToolRow>
              {undoButton}
              {doubtful.length > 0 && (
                <ToolButton title={`Check next (${doubtful.length})`} onPress={showNext} />
              )}
            </ToolRow>
          </>
        )}
      </Panel>
      {picking && (
        <CardPicker
          title={picking === 'add' ? 'Add a card' : 'Change card'}
          initialColor={(picking === 'change' && card?.color) || 'blue'}
          used={usedCards(board)}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

function hintForCard(card: PlacedCard, inDoubt: boolean): Hint {
  if (!inDoubt)
    return { text: 'Drag the card to move it. It snaps onto matching shapes.', warn: false };
  if (card.unsure)
    return { text: 'Is this card right? Compare it with the photo, then fix it or tap Correct.', warn: true };
  return { text: 'This card is on the board twice, but each exists only once. Change or delete one.', warn: true };
}

/** What to check on the board. `photo` is null once the user has made edits. */
function hintFor(
  board: Board,
  scores: Scores,
  doubtful: number,
  photo: { steep: boolean; scores: Scores } | null,
): Hint {
  if (board.cards.length === 0)
    return {
      text: 'No cards recognized. Try a sharper photo taken from straight above.',
      warn: true,
    };
  if (photo?.steep)
    return {
      text: 'Taken at a steep angle, so cards may be wrong. For the best result, retake it from straight above.',
      warn: true,
    };
  const differing = photo ? TACTA_COLORS.filter((c) => photo.scores[c] !== scores[c]) : [];
  if (photo && differing.length > 0) {
    const list = differing.map((c) => `${CARD[c].name} ${photo.scores[c]}`).join(', ');
    return { text: `The photo count differs (${list}). Compare the cards with the photo.`, warn: true };
  }
  if (doubtful > 0)
    return {
      text: `Check the ${doubtful === 1 ? 'card' : `${doubtful} cards`} outlined in yellow.`,
      warn: true,
    };
  return { text: 'Tap a card to move, turn, flip or replace it.', warn: false };
}

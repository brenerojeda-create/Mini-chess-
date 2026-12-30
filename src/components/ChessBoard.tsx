import React, { useMemo, useRef, useState } from 'react';
import { findKing, isInCheck } from '../chess/rules';
import {
  BOARD_SIZE,
  Color,
  FILES,
  Move,
  PIECE_SPANISH_NAME,
  Position,
  RANKS,
} from '../chess/types';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  position: Position;
  flipped: boolean;
  interactive: boolean;
  legalMoves: Move[];
  selectedSquare: number | null;
  lastMove: Move | null;
  evalCp: number;
  isMate: boolean;
  mateIn: number | null;
  pendingPromotion: Move[] | null;
  onSelectSquare: (sq: number) => void;
  onTryMove: (from: number, to: number) => void;
  onChoosePromotion: (move: Move) => void;
  onCancelPromotion: () => void;
  showEvalBar?: boolean;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  position,
  flipped,
  interactive,
  legalMoves,
  selectedSquare,
  lastMove,
  evalCp,
  isMate,
  mateIn,
  pendingPromotion,
  onSelectSquare,
  onTryMove,
  onChoosePromotion,
  onCancelPromotion,
  showEvalBar = true,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [draggingFrom, setDraggingFrom] = useState<number | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverSq, setHoverSq] = useState<number | null>(null);

  const checkKingSq = useMemo(() => {
    const color: Color = position.turn;
    if (isInCheck(position.board, color)) {
      return findKing(position.board, color);
    }
    return -1;
  }, [position]);

  const targetMovesBySq = useMemo(() => {
    const map = new Map<number, Move[]>();
    if (selectedSquare === null) return map;
    for (const m of legalMoves) {
      if (m.from === selectedSquare) {
        const list = map.get(m.to) || [];
        list.push(m);
        map.set(m.to, list);
      }
    }
    return map;
  }, [legalMoves, selectedSquare]);

  // White share of the evaluation bar (0..100%)
  const whitePercent = useMemo(() => {
    if (isMate && mateIn !== null) {
      return mateIn > 0 ? 100 : 0;
    }
    const clamped = Math.max(-900, Math.min(900, evalCp));
    const pct = 50 + (Math.tanh(clamped / 360) * 48);
    return Math.max(2, Math.min(98, pct));
  }, [evalCp, isMate, mateIn]);

  const evalLabel = useMemo(() => {
    if (isMate && mateIn !== null) {
      return `M${Math.abs(mateIn)}`;
    }
    const val = (evalCp / 100).toFixed(1);
    return evalCp > 0 ? `+${val}` : evalCp === 0 ? '0.0' : val;
  }, [evalCp, isMate, mateIn]);

  const getSquareFromPoint = (clientX: number, clientY: number): number | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const visCol = Math.min(BOARD_SIZE - 1, Math.floor((x / rect.width) * BOARD_SIZE));
    const visRow = Math.min(BOARD_SIZE - 1, Math.floor((y / rect.height) * BOARD_SIZE));
    const row = flipped ? BOARD_SIZE - 1 - visRow : visRow;
    const col = flipped ? BOARD_SIZE - 1 - visCol : visCol;
    return row * BOARD_SIZE + col;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, sq: number) => {
    if (!interactive || e.button !== 0 || pendingPromotion) return;
    const piece = position.board[sq];
    const isOwn = position.turn === 'w' ? piece > 0 : piece < 0;

    if (isOwn) {
      onSelectSquare(sq);
      setDraggingFrom(sq);
      setDragPos({ x: e.clientX, y: e.clientY });
      setHoverSq(sq);
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (selectedSquare !== null) {
      onTryMove(selectedSquare, sq);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingFrom === null) return;
    setDragPos({ x: e.clientX, y: e.clientY });
    setHoverSq(getSquareFromPoint(e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingFrom === null) return;
    const dropSq = getSquareFromPoint(e.clientX, e.clientY);
    const fromSq = draggingFrom;
    setDraggingFrom(null);
    setDragPos(null);
    setHoverSq(null);
    if (dropSq !== null && dropSq !== fromSq) {
      onTryMove(fromSq, dropSq);
    }
  };

  const visRows = flipped ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4];
  const visCols = flipped ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4];

  const whiteAdvantage = isMate && mateIn !== null ? mateIn > 0 : evalCp >= 0;

  return (
    <div className="flex items-stretch gap-3 w-full select-none">
      {/* Vertical Evaluation Bar */}
      {showEvalBar && (
        <div
          className="relative w-6 shrink-0 rounded-md overflow-hidden bg-[#221d19] border border-[#3d352c] flex flex-col justify-between"
          aria-label={`Evaluación: ${evalLabel}`}
          title={`Evaluación: ${evalLabel}`}
        >
          {/* Black / White regions swap when flipped */}
          <div
            className="w-full transition-all duration-300 ease-out"
            style={{
              height: `${flipped ? whitePercent : 100 - whitePercent}%`,
              backgroundColor: flipped ? '#efe6d5' : '#26211c',
            }}
          />
          <div
            className="w-full flex-1 transition-all duration-300 ease-out"
            style={{
              backgroundColor: flipped ? '#26211c' : '#efe6d5',
            }}
          />
          <span
            className={`absolute left-1/2 -translate-x-1/2 font-mono text-[9px] font-semibold tabular-nums leading-none pointer-events-none ${
              whiteAdvantage
                ? flipped
                  ? 'top-1.5 text-[#1b1815]'
                  : 'bottom-1.5 text-[#1b1815]'
                : flipped
                  ? 'bottom-1.5 text-[#efe6d5]'
                  : 'top-1.5 text-[#efe6d5]'
            }`}
          >
            {evalLabel}
          </span>
        </div>
      )}

      {/* Wooden Board Frame */}
      <div className="relative flex-1 aspect-square board-frame rounded-xl p-2.5 sm:p-3.5">
        <div
          ref={boardRef}
          className="relative w-full h-full grid grid-cols-5 grid-rows-5 rounded-[6px] overflow-hidden ring-1 ring-black/60 touch-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            setDraggingFrom(null);
            setDragPos(null);
            setHoverSq(null);
          }}
        >
          {visRows.map((row, vRowIdx) =>
            visCols.map((col, vColIdx) => {
              const sq = row * BOARD_SIZE + col;
              const isLight = (row + col) % 2 === 0;
              const piece = position.board[sq];
              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isCheckSq = sq === checkKingSq;
              const targetMoves = targetMovesBySq.get(sq);
              const isLegalTarget = Boolean(targetMoves && targetMoves.length > 0);
              const isCaptureTarget =
                isLegalTarget && (piece !== 0 || targetMoves?.some((m) => m.isEnPassant));
              const isDragHover = draggingFrom !== null && hoverSq === sq && isLegalTarget;
              const isBeingDragged = draggingFrom === sq && dragPos !== null;

              const pieceName = piece !== 0 ? PIECE_SPANISH_NAME[Math.abs(piece)] : '';
              const pieceColorLabel = piece > 0 ? 'blanca' : 'negra';
              const coordLabel = `${FILES[col]}${RANKS[row]}`;

              return (
                <div
                  key={sq}
                  data-square={coordLabel}
                  role="button"
                  tabIndex={interactive ? 0 : -1}
                  aria-label={`${coordLabel}${piece ? `, ${pieceName} ${pieceColorLabel}` : ', casilla vacía'}`}
                  onPointerDown={(e) => handlePointerDown(e, sq)}
                  onKeyDown={(e) => {
                    if (!interactive) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const isOwn = position.turn === 'w' ? piece > 0 : piece < 0;
                      if (isOwn) onSelectSquare(sq);
                      else if (selectedSquare !== null) onTryMove(selectedSquare, sq);
                    }
                  }}
                  className={`relative flex items-center justify-center transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#c89b54] ${
                    isLight ? 'board-square-light' : 'board-square-dark'
                  } ${isCheckSq ? 'square-in-check' : ''} ${
                    interactive ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* Last move tint */}
                  {(isLastFrom || isLastTo) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: isLastTo
                          ? 'rgba(200, 155, 84, 0.42)'
                          : 'rgba(200, 155, 84, 0.24)',
                      }}
                    />
                  )}

                  {/* Selected square tint */}
                  {isSelected && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: 'rgba(217, 176, 107, 0.5)',
                        boxShadow: 'inset 0 0 0 2px rgba(255, 240, 200, 0.65)',
                      }}
                    />
                  )}

                  {/* Drag hover highlight */}
                  {isDragHover && (
                    <div className="absolute inset-0 pointer-events-none ring-4 ring-inset ring-[#c89b54]/85" />
                  )}

                  {/* Rank coordinate (left edge) */}
                  {vColIdx === 0 && (
                    <span
                      className={`absolute top-1 left-1.5 text-[10px] sm:text-[11px] font-mono font-semibold leading-none pointer-events-none ${
                        isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/85'
                      }`}
                    >
                      {RANKS[row]}
                    </span>
                  )}

                  {/* File coordinate (bottom edge) */}
                  {vRowIdx === BOARD_SIZE - 1 && (
                    <span
                      className={`absolute bottom-1 right-1.5 text-[10px] sm:text-[11px] font-mono font-semibold leading-none pointer-events-none ${
                        isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/85'
                      }`}
                    >
                      {FILES[col]}
                    </span>
                  )}

                  {/* Piece */}
                  {piece !== 0 && !isBeingDragged && (
                    <div
                      className={`relative z-10 w-[82%] h-[82%] flex items-center justify-center pointer-events-none ${
                        isLastTo ? 'animate-piece-settle' : ''
                      }`}
                    >
                      <ChessPiece code={piece} className="w-full h-full" />
                    </div>
                  )}

                  {/* Subtle ghost piece on origin while dragging */}
                  {piece !== 0 && isBeingDragged && (
                    <div className="relative z-10 w-[78%] h-[78%] opacity-25 pointer-events-none">
                      <ChessPiece code={piece} className="w-full h-full" />
                    </div>
                  )}

                  {/* Legal move indicator */}
                  {isLegalTarget && !isCaptureTarget && (
                    <div className="absolute z-20 w-[26%] h-[26%] rounded-full bg-[#1b1815]/32 ring-1 ring-white/20 pointer-events-none" />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <div className="absolute z-20 inset-[7%] rounded-full border-[5px] sm:border-[6px] border-[#1b1815]/34 pointer-events-none" />
                  )}
                </div>
              );
            }),
          )}

          {/* Promotion Picker Overlay */}
          {pendingPromotion && pendingPromotion.length > 0 && (
            <div
              className="absolute inset-0 z-40 bg-[#13110f]/72 backdrop-blur-[2px] flex items-center justify-center p-4"
              onClick={onCancelPromotion}
            >
              <div
                className="bg-[#1b1815] border border-[#c89b54]/50 rounded-xl p-4 shadow-2xl max-w-[320px] w-full"
                onClick={(e) => e.stopPropagation()}
              >
                <p className="text-sm font-semibold text-[#f2ece2] text-center mb-3">
                  Elige la pieza de coronación
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {pendingPromotion.map((m) => (
                    <button
                      key={m.promotion}
                      type="button"
                      onClick={() => onChoosePromotion(m)}
                      className="flex flex-col items-center justify-center gap-1 p-2 rounded-lg bg-[#26211c] hover:bg-[#352d25] border border-[#3d352c] hover:border-[#c89b54] transition-colors cursor-pointer"
                    >
                      <div className="w-11 h-11">
                        <ChessPiece code={m.promotion!} />
                      </div>
                      <span className="text-[11px] text-[#dfd5c5] whitespace-nowrap">
                        {PIECE_SPANISH_NAME[Math.abs(m.promotion!)]}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onCancelPromotion}
                  className="mt-3 w-full py-1.5 text-xs text-[#b8ab96] hover:text-[#f2ece2] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating dragged piece */}
        {draggingFrom !== null && dragPos && (
          <div
            className="fixed z-50 pointer-events-none w-16 h-16 sm:w-20 sm:h-20 -translate-x-1/2 -translate-y-1/2"
            style={{ left: dragPos.x, top: dragPos.y }}
          >
            <ChessPiece code={position.board[draggingFrom]} />
          </div>
        )}
      </div>
    </div>
  );
};

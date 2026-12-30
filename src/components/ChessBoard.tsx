import React, { useMemo, useRef, useState } from 'react';
import { getCheckedJumboKings } from '../chess/jumbo';
import { findKing, isInCheck } from '../chess/rules';
import {
  BOARD_SIZE,
  BoardThemeId,
  BoardVariant,
  Color,
  FILES,
  JUMBO_FILES,
  JUMBO_RANKS,
  JUMBO_SIZE,
  Move,
  PIECE_SPANISH_NAME,
  PieceSetId,
  Position,
  RANKS,
} from '../chess/types';
import { ChessPiece } from './ChessPiece';

interface ChessBoardProps {
  variant?: BoardVariant;
  position: Position;
  flipped: boolean;
  interactive: boolean;
  legalMoves: Move[];
  selectedSquare: number | null;
  lastMove: Move | null;
  suggestedMove?: { from: number; to: number } | null;
  evalCp: number;
  isMate: boolean;
  mateIn: number | null;
  pendingPromotion: Move[] | null;
  onSelectSquare: (sq: number) => void;
  onTryMove: (from: number, to: number) => void;
  onChoosePromotion: (move: Move) => void;
  onCancelPromotion: () => void;
  showEvalBar?: boolean;
  boardTheme?: BoardThemeId;
  pieceSet?: PieceSetId;
  frameClassName?: string;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  variant = 'mini5',
  position,
  flipped,
  interactive,
  legalMoves,
  selectedSquare,
  lastMove,
  suggestedMove = null,
  evalCp,
  isMate,
  mateIn,
  pendingPromotion,
  onSelectSquare,
  onTryMove,
  onChoosePromotion,
  onCancelPromotion,
  showEvalBar = true,
  boardTheme = 'clasica',
  pieceSet = 'clasico',
}) => {
  const isJumbo = variant === 'jumbo16';
  const size = isJumbo ? JUMBO_SIZE : BOARD_SIZE;
  const files = isJumbo ? JUMBO_FILES : FILES;
  const ranks = isJumbo ? JUMBO_RANKS : RANKS;

  const boardRef = useRef<HTMLDivElement>(null);
  const [draggingFrom, setDraggingFrom] = useState<number | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverSq, setHoverSq] = useState<number | null>(null);

  const checkedKingSquares = useMemo(() => {
    const set = new Set<number>();
    const color: Color = position.turn;
    if (isJumbo) {
      for (const sq of getCheckedJumboKings(position.board, color)) {
        set.add(sq);
      }
    } else if (isInCheck(position.board, color)) {
      const kSq = findKing(position.board, color);
      if (kSq >= 0) set.add(kSq);
    }
    return set;
  }, [position, isJumbo]);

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
    const visCol = Math.min(size - 1, Math.floor((x / rect.width) * size));
    const visRow = Math.min(size - 1, Math.floor((y / rect.height) * size));
    const row = flipped ? size - 1 - visRow : visRow;
    const col = flipped ? size - 1 - visCol : visCol;
    return row * size + col;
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

  const visRows = useMemo(
    () => Array.from({ length: size }, (_, i) => (flipped ? size - 1 - i : i)),
    [size, flipped],
  );
  const visCols = visRows;

  const activeSuggestedMove = useMemo(() => {
    if (!suggestedMove) return null;
    if (suggestedMove.from < 0 || suggestedMove.from >= size * size) return null;
    const p = position.board[suggestedMove.from];
    if (p === 0) return null;
    const belongsToTurn = position.turn === 'w' ? p > 0 : p < 0;
    return belongsToTurn ? suggestedMove : null;
  }, [suggestedMove, position.board, position.turn, size]);

  const sqCenter = (sq: number) => {
    const r = Math.floor(sq / size);
    const c = sq % size;
    const visR = flipped ? size - 1 - r : r;
    const visC = flipped ? size - 1 - c : c;
    return { x: visC + 0.5, y: visR + 0.5 };
  };

  const renderArrow = (
    fromSq: number,
    toSq: number,
    color: string,
    markerId: string,
    strokeRatio: number,
    opacity: number,
  ) => {
    if (fromSq < 0 || toSq < 0 || fromSq === toSq || fromSq >= size * size || toSq >= size * size) {
      return null;
    }
    const a = sqCenter(fromSq);
    const b = sqCenter(toSq);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return null;
    const ux = dx / len;
    const uy = dy / len;
    const tipPull = isJumbo ? 0.28 : 0.24;
    const x2 = b.x - ux * tipPull;
    const y2 = b.y - uy * tipPull;
    return (
      <g opacity={opacity}>
        <line
          x1={a.x}
          y1={a.y}
          x2={x2}
          y2={y2}
          stroke="rgba(19, 17, 15, 0.45)"
          strokeWidth={strokeRatio * 1.45}
          strokeLinecap="round"
        />
        <circle cx={a.x} cy={a.y} r={strokeRatio * 1.15} fill={color} />
        <line
          x1={a.x}
          y1={a.y}
          x2={x2}
          y2={y2}
          stroke={color}
          strokeWidth={strokeRatio}
          strokeLinecap="round"
          markerEnd={`url(#${markerId})`}
        />
      </g>
    );
  };

  return (
    <div className="flex flex-col gap-1 w-full select-none">
      {/* Slim Horizontal Evaluation Bar (zero horizontal width wasted, no clipped text) */}
      {showEvalBar && (
        <div
          className="relative h-2 w-full rounded-full overflow-hidden bg-[#26211c] border border-[#3d352c] flex"
          aria-label={`Evaluación: ${evalLabel}`}
          title={`Evaluación: ${evalLabel}`}
        >
          <div
            className="h-full transition-all duration-300 ease-out"
            style={{
              width: `${flipped ? 100 - whitePercent : whitePercent}%`,
              backgroundColor: flipped ? '#26211c' : '#efe6d5',
            }}
          />
          <div
            className="h-full flex-1 transition-all duration-300 ease-out"
            style={{
              backgroundColor: flipped ? '#efe6d5' : '#26211c',
            }}
          />
        </div>
      )}

      {/* Board Frame (edge-to-edge on mobile/tablet) */}
      <div
        className={`relative w-full aspect-square board-frame-${boardTheme} rounded-xl ${
          isJumbo ? 'p-1 sm:p-1.5' : 'p-2 sm:p-3'
        } transition-colors duration-300`}
      >
        <div
          ref={boardRef}
          className={`relative w-full h-full grid rounded-[6px] overflow-hidden ring-1 ring-black/60 touch-none board-theme-${boardTheme}`}
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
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
              const sq = row * size + col;
              const isLight = (row + col) % 2 === 0;
              const piece = position.board[sq];
              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isCheckSq = checkedKingSquares.has(sq);
              const targetMoves = targetMovesBySq.get(sq);
              const isLegalTarget = Boolean(targetMoves && targetMoves.length > 0);
              const isCaptureTarget =
                isLegalTarget && (piece !== 0 || targetMoves?.some((m) => m.isEnPassant));
              const isDragHover = draggingFrom !== null && hoverSq === sq && isLegalTarget;
              const isBeingDragged = draggingFrom === sq && dragPos !== null;

              const pieceName = piece !== 0 ? PIECE_SPANISH_NAME[Math.abs(piece)] : '';
              const pieceColorLabel = piece > 0 ? 'blanca' : 'negra';
              const coordLabel = `${files[col]}${ranks[row]}`;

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
                    isLight ? 'sq-light' : 'sq-dark'
                  } ${isCheckSq ? 'square-in-check' : ''} ${
                    interactive ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* Last move tint (high-contrast origin + destination) */}
                  {(isLastFrom || isLastTo) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: isLastTo
                          ? 'rgba(245, 180, 62, 0.58)'
                          : 'rgba(245, 180, 62, 0.36)',
                        boxShadow: isLastTo
                          ? isJumbo
                            ? 'inset 0 0 0 2px rgba(255, 234, 170, 0.96)'
                            : 'inset 0 0 0 3px rgba(255, 234, 170, 0.96)'
                          : isJumbo
                            ? 'inset 0 0 0 1px rgba(255, 214, 128, 0.65)'
                            : 'inset 0 0 0 2px rgba(255, 214, 128, 0.65)',
                      }}
                    />
                  )}

                  {/* Suggested target ring */}
                  {activeSuggestedMove && activeSuggestedMove.to === sq && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        boxShadow: isJumbo
                          ? 'inset 0 0 0 1.5px rgba(52, 211, 153, 0.92)'
                          : 'inset 0 0 0 3px rgba(52, 211, 153, 0.92)',
                        backgroundColor: 'rgba(16, 185, 129, 0.22)',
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
                      className={`absolute ${
                        isJumbo
                          ? 'top-[1px] left-[2px] text-[7px] sm:text-[8px]'
                          : 'top-1 left-1.5 text-[10px] sm:text-[11px]'
                      } font-mono font-semibold leading-none pointer-events-none ${
                        boardTheme === 'clara'
                          ? isLight
                            ? 'text-[#6c6457]'
                            : 'text-[#f8f5ef]'
                          : boardTheme === 'oscura'
                            ? isLight
                              ? 'text-[#22201e]'
                              : 'text-[#cfc9be]'
                            : isLight
                              ? 'text-[#6e4d33]'
                              : 'text-[#e9d9be]/85'
                      }`}
                    >
                      {ranks[row]}
                    </span>
                  )}

                  {/* File coordinate (bottom edge) */}
                  {vRowIdx === size - 1 && (
                    <span
                      className={`absolute ${
                        isJumbo
                          ? 'bottom-[1px] right-[2px] text-[7px] sm:text-[8px]'
                          : 'bottom-1 right-1.5 text-[10px] sm:text-[11px]'
                      } font-mono font-semibold leading-none pointer-events-none ${
                        boardTheme === 'clara'
                          ? isLight
                            ? 'text-[#6c6457]'
                            : 'text-[#f8f5ef]'
                          : boardTheme === 'oscura'
                            ? isLight
                              ? 'text-[#22201e]'
                              : 'text-[#cfc9be]'
                            : isLight
                              ? 'text-[#6e4d33]'
                              : 'text-[#e9d9be]/85'
                      }`}
                    >
                      {files[col]}
                    </span>
                  )}

                  {/* Piece */}
                  {piece !== 0 && !isBeingDragged && (
                    <div
                      className={`relative z-10 ${
                        isJumbo ? 'w-[92%] h-[92%]' : 'w-[82%] h-[82%]'
                      } flex items-center justify-center pointer-events-none ${
                        isLastTo ? 'animate-piece-settle' : ''
                      }`}
                    >
                      <ChessPiece code={piece} pieceSet={pieceSet} className="w-full h-full" />
                    </div>
                  )}

                  {/* Subtle ghost piece on origin while dragging */}
                  {piece !== 0 && isBeingDragged && (
                    <div
                      className={`relative z-10 ${
                        isJumbo ? 'w-[88%] h-[88%]' : 'w-[78%] h-[78%]'
                      } opacity-25 pointer-events-none`}
                    >
                      <ChessPiece code={piece} pieceSet={pieceSet} className="w-full h-full" />
                    </div>
                  )}

                  {/* Legal move indicator */}
                  {isLegalTarget && !isCaptureTarget && (
                    <div
                      className={`absolute z-20 ${
                        isJumbo ? 'w-[30%] h-[30%]' : 'w-[26%] h-[26%]'
                      } rounded-full bg-[#1b1815]/38 ring-1 ring-white/20 pointer-events-none`}
                    />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <div
                      className={`absolute z-20 inset-[7%] rounded-full ${
                        isJumbo ? 'border-[2.5px] sm:border-[3px]' : 'border-[5px] sm:border-[6px]'
                      } border-[#1b1815]/42 pointer-events-none`}
                    />
                  )}
                </div>
              );
            }),
          )}

          {/* SVG Arrow Overlay: Last Move (amber) & Suggested Move (emerald) */}
          {(lastMove || activeSuggestedMove) && (
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="absolute inset-0 w-full h-full pointer-events-none z-25"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="arrow-last-move"
                  markerWidth="3.6"
                  markerHeight="3.6"
                  refX="1.8"
                  refY="1.8"
                  orient="auto"
                >
                  <path d="M0,0.3 L3.3,1.8 L0,3.3 Z" fill="#f0b651" />
                </marker>
                <marker
                  id="arrow-suggested"
                  markerWidth="3.6"
                  markerHeight="3.6"
                  refX="1.8"
                  refY="1.8"
                  orient="auto"
                >
                  <path d="M0,0.3 L3.3,1.8 L0,3.3 Z" fill="#34d399" />
                </marker>
              </defs>
              {lastMove &&
                renderArrow(
                  lastMove.from,
                  lastMove.to,
                  '#f0b651',
                  'arrow-last-move',
                  isJumbo ? 0.16 : 0.13,
                  0.78,
                )}
              {activeSuggestedMove &&
                renderArrow(
                  activeSuggestedMove.from,
                  activeSuggestedMove.to,
                  '#34d399',
                  'arrow-suggested',
                  isJumbo ? 0.20 : 0.16,
                  0.92,
                )}
            </svg>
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
                        <ChessPiece code={m.promotion!} pieceSet={pieceSet} />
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
            className={`fixed z-50 pointer-events-none ${
              isJumbo ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-16 h-16 sm:w-20 sm:h-20'
            } -translate-x-1/2 -translate-y-1/2`}
            style={{ left: dragPos.x, top: dragPos.y }}
          >
            <ChessPiece code={position.board[draggingFrom]} pieceSet={pieceSet} />
          </div>
        )}
      </div>
    </div>
  );
};

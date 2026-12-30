import React from 'react';
import { PieceSetId } from '../chess/types';
import { ChessPiece } from './ChessPiece';

interface PlayerBarProps {
  label: string;
  roleDetail: string;
  color: 'w' | 'b';
  pieceSet?: PieceSetId;
  isActive: boolean;
  isThinking: boolean;
  capturedPieces: number[];
  materialAdvantage: number; // positive if THIS player is ahead
  clockEnabled: boolean;
  timeRemainingMs: number;
  inCheck: boolean;
  isWinner?: boolean;
}

export function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = safe / 1000;
  if (totalSeconds < 10) {
    const secs = Math.floor(totalSeconds);
    const tenths = Math.floor((safe % 1000) / 100);
    return `00:0${secs}.${tenths}`;
  }
  const rounded = Math.ceil(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  label,
  roleDetail,
  color,
  pieceSet = 'clasico',
  isActive,
  isThinking,
  capturedPieces,
  materialAdvantage,
  clockEnabled,
  timeRemainingMs,
  inCheck,
  isWinner = false,
}) => {
  const isLowTime = clockEnabled && timeRemainingMs < 15000;
  const isCriticalTime = clockEnabled && timeRemainingMs < 10000;

  return (
    <div className="flex items-center justify-between gap-3 py-2 px-1">
      <div className="flex items-center gap-3 min-w-0">
        {/* Piece side crest */}
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
            color === 'w'
              ? 'bg-[#e9d9be]/15 border-[#e9d9be]/35'
              : 'bg-[#26211c] border-[#4d4236]'
          } ${isActive || isWinner ? 'ring-2 ring-[#c89b54]' : ''}`}
        >
          <div className="w-7 h-7">
            <ChessPiece code={color === 'w' ? 6 : -6} pieceSet={pieceSet} />
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm leading-tight">
            <span className="font-semibold text-[#f2ece2] truncate">{label}</span>
            <span aria-hidden="true" className="text-[#5c5144]">
              ·
            </span>
            <span className="text-xs text-[#b8ab96] truncate">
              {isThinking ? 'Pensando…' : roleDetail}
            </span>
            {isWinner && (
              <>
                <span aria-hidden="true" className="text-[#5c5144]">
                  ·
                </span>
                <span className="text-xs font-semibold text-[#d9b06b] whitespace-nowrap">
                  Ganador
                </span>
              </>
            )}
            {inCheck && !isWinner && (
              <>
                <span aria-hidden="true" className="text-[#5c5144]">
                  ·
                </span>
                <span className="text-xs font-semibold text-[#e0766d] whitespace-nowrap">Jaque</span>
              </>
            )}
          </div>

          {/* Captured pieces + material lead */}
          <div className="flex items-center gap-1 mt-1 min-h-[20px]">
            <div className="flex items-center -space-x-1">
              {capturedPieces.map((code, idx) => (
                <div key={`${code}-${idx}`} className="w-4 h-4 opacity-90">
                  <ChessPiece code={code} pieceSet={pieceSet} />
                </div>
              ))}
            </div>
            {materialAdvantage > 0 && (
              <span className="text-[11px] font-mono font-medium text-[#d9b06b] ml-1.5 tabular-nums">
                +{materialAdvantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Clock */}
      {clockEnabled ? (
        <div
          className={`font-mono text-lg sm:text-xl font-semibold tabular-nums px-3 py-1.5 rounded-lg border transition-colors shrink-0 ${
            isCriticalTime && isActive
              ? 'bg-[#c7534a]/20 border-[#c7534a]/70 text-[#f7b2ac]'
              : isLowTime && isActive
                ? 'bg-[#c89b54]/20 border-[#c89b54]/70 text-[#f0d096]'
                : isActive
                  ? 'bg-[#2a231c] border-[#c89b54]/60 text-[#f8f3ea]'
                  : 'bg-[#1b1815] border-[#2c2620] text-[#9b8e7b]'
          }`}
          aria-live={isCriticalTime ? 'polite' : 'off'}
        >
          {formatClock(timeRemainingMs)}
        </div>
      ) : (
        <span className="text-xs font-mono text-[#7c705f] shrink-0 whitespace-nowrap">
          {isActive ? 'Turno' : 'Espera'}
        </span>
      )}
    </div>
  );
};

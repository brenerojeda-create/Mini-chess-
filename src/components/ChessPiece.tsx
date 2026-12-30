import React from 'react';
import { PieceSetId } from '../chess/types';

interface ChessPieceProps {
  code: number; // positive = White (1..6), negative = Black (-1..-6)
  pieceSet?: PieceSetId;
  className?: string;
}

function getPiecePalette(isWhite: boolean, pieceSet: PieceSetId) {
  if (pieceSet === 'rojas') {
    return isWhite
      ? { fill: '#faf7f0', fillAccent: '#e6dfd1', stroke: '#2a221b', strokeInner: '#594b3e' }
      : { fill: '#b82e38', fillAccent: '#821921', stroke: '#2b090c', strokeInner: '#f3cfd2' };
  }
  if (pieceSet === 'pastel') {
    // Rosa (blancas) vs Celeste (negras) con contorno nítido para alta legibilidad en las 3 mesas
    return isWhite
      ? { fill: '#f598ba', fillAccent: '#d96993', stroke: '#3c1625', strokeInner: '#ffe6f0' }
      : { fill: '#57b8ee', fillAccent: '#2f8ec7', stroke: '#102c3d', strokeInner: '#e4f5ff' };
  }
  return isWhite
    ? { fill: '#f7f1e5', fillAccent: '#e1d4bc', stroke: '#231d17', strokeInner: '#4a3d31' }
    : { fill: '#24201c', fillAccent: '#3a332d', stroke: '#d8cab0', strokeInner: '#a89980' };
}

/**
 * Custom classic Staunton-inspired SVG chess pieces crafted for crisp
 * visibility on classic wood, light marble, and dark slate 5x5 boards.
 */
export const ChessPiece: React.FC<ChessPieceProps> = ({
  code,
  pieceSet = 'clasico',
  className = 'w-full h-full',
}) => {
  if (code === 0) return null;
  const isWhite = code > 0;
  const type = Math.abs(code);
  const { fill, fillAccent, stroke, strokeInner } = getPiecePalette(isWhite, pieceSet);

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      role="img"
      aria-hidden="true"
      style={{
        filter: isWhite
          ? 'drop-shadow(0 2px 2px rgba(20, 14, 10, 0.42))'
          : 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.55))',
      }}
    >
      {/* PAWN */}
      {type === 1 && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
          <path
            d="M12.5 36.2h20"
            stroke={strokeInner}
            strokeWidth="1.3"
            fill="none"
            opacity="0.7"
          />
          <ellipse cx="22.5" cy="12.2" rx="1.7" ry="1.2" fill={fillAccent} opacity="0.65" />
        </g>
      )}

      {/* KNIGHT */}
      {type === 2 && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
          <circle cx="9.2" cy="25.5" r="0.9" fill={stroke} />
          <path
            d="M15.2 15.6c-.45 1.45-1.6 3.5-2.6 4.7"
            fill="none"
            stroke={strokeInner}
            strokeWidth="1.4"
          />
          <path
            d="M24.55 10.4L24.1 11.85L24.6 12c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z"
            fill={fillAccent}
            opacity={isWhite ? '0.65' : '0.45'}
          />
          <path d="M13 38.5h25.5" stroke={strokeInner} strokeWidth="1.3" opacity="0.65" />
        </g>
      )}

      {/* BISHOP */}
      {type === 3 && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <g fill={fill} stroke={stroke} strokeWidth="1.8">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <circle cx="22.5" cy="8" r="2.6" />
          </g>
          <path
            d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"
            fill="none"
            stroke={strokeInner}
            strokeWidth="1.6"
          />
        </g>
      )}

      {/* ROOK */}
      {type === 4 && (
        <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" fill={fill} />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={strokeInner} strokeWidth="1.4" />
          <path d="M14.5 20.5h16M14.5 25.5h16" fill="none" stroke={strokeInner} strokeWidth="1" opacity="0.45" />
        </g>
      )}

      {/* QUEEN */}
      {type === 5 && (
        <g fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="22.5" cy="8" r="2.3" />
          <circle cx="31" cy="9" r="2.2" />
          <circle cx="39" cy="12" r="2.2" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path
            d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"
            fill="none"
            stroke={strokeInner}
            strokeWidth="1.4"
          />
          <path
            d="M10.5 36.5c7-1.2 17-1.2 24 0"
            fill="none"
            stroke={strokeInner}
            strokeWidth="1.2"
            opacity="0.7"
          />
        </g>
      )}

      {/* KING */}
      {type === 6 && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2.1" />
          <path
            d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
          <path
            d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
          <path
            d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0"
            fill="none"
            stroke={strokeInner}
            strokeWidth="1.4"
          />
        </g>
      )}
    </svg>
  );
};

import React from 'react';
import { createJumboInitialPosition, JUMBO_INITIAL_FEN } from '../chess/jumbo';
import { createInitialPosition } from '../chess/rules';
import {
  BOARD_SIZE,
  BoardThemeId,
  FILES,
  JUMBO_FILES,
  JUMBO_RANKS,
  JUMBO_SIZE,
  JUMBO_SQUARES,
  PieceSetId,
  RANKS,
} from '../chess/types';
import { ChessPiece } from './ChessPiece';

interface RulesViewProps {
  onBackToBoard: () => void;
  boardTheme?: BoardThemeId;
  pieceSet?: PieceSetId;
}

export const RulesView: React.FC<RulesViewProps> = ({
  onBackToBoard,
  boardTheme = 'clasica',
  pieceSet = 'clasico',
}) => {
  const initialPos = createInitialPosition();
  const jumboInit = createJumboInitialPosition();

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2c2620] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono text-[#c89b54]">Variante clásica de 1969</p>
          <h1
            className="text-3xl sm:text-4xl font-semibold text-[#f2ece2] tracking-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Reglas de Gardner 5×5
          </h1>
          <p className="text-[15px] text-[#b8ab96] leading-relaxed">
            Creado por Martin Gardner, este ajedrez conserva las cinco piezas mayores y menores (torre,
            caballo, alfil, dama y rey) más sus cinco peones por bando en un tablero compacto de 25
            casillas. Con juego perfecto está demostrado que es tablas teóricas.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToBoard}
          className="px-4 py-2 rounded-lg bg-[#c89b54] hover:bg-[#d9b06b] text-[#13110f] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
        >
          Volver al tablero
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Mini starting diagram */}
        <div className="lg:col-span-5 space-y-3">
          <div className={`board-frame-${boardTheme} rounded-xl p-3 max-w-[340px] mx-auto lg:mx-0`}>
            <div className={`grid grid-cols-5 grid-rows-5 aspect-square rounded-[5px] overflow-hidden ring-1 ring-black/60 board-theme-${boardTheme}`}>
              {Array.from({ length: 25 }).map((_, sq) => {
                const r = Math.floor(sq / BOARD_SIZE);
                const c = sq % BOARD_SIZE;
                const isLight = (r + c) % 2 === 0;
                const piece = initialPos.board[sq];
                return (
                  <div
                    key={sq}
                    className={`relative flex items-center justify-center ${
                      isLight ? 'sq-light' : 'sq-dark'
                    }`}
                  >
                    {c === 0 && (
                      <span
                        className={`absolute top-0.5 left-1 text-[9px] font-mono font-semibold ${
                          isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/80'
                        }`}
                      >
                        {RANKS[r]}
                      </span>
                    )}
                    {r === 4 && (
                      <span
                        className={`absolute bottom-0.5 right-1 text-[9px] font-mono font-semibold ${
                          isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/80'
                        }`}
                      >
                        {FILES[c]}
                      </span>
                    )}
                    {piece !== 0 && (
                      <div className="w-[82%] h-[82%]">
                        <ChessPiece code={piece} pieceSet={pieceSet} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="text-xs text-[#b8ab96] space-y-1 max-w-[340px] mx-auto lg:mx-0">
            <p className="font-mono text-[#dfd5c5]">rnbqk/ppppp/5/PPPPP/RNBQK w Qq - 0 1</p>
            <p>
              Negras arriba (fila 5: T C A D R) y blancas abajo (fila 1: T C A D R). Los reyes se
              enfrentan directamente por la columna <span className="font-mono text-[#f2ece2]">e</span>.
            </p>
          </div>
        </div>

        {/* Rule breakdown */}
        <div className="lg:col-span-7 divide-y divide-[#2c2620]">
          <div className="pb-5 space-y-1.5">
            <h2 className="text-base font-semibold text-[#f2ece2]">01. Movimiento y objetivo</h2>
            <p className="text-sm text-[#b8ab96] leading-relaxed">
              Todas las piezas mueven y capturan igual que en el ajedrez estándar FIDE: la torre en línea
              recta, el alfil en diagonal, la dama en ambas direcciones, el caballo en «L», el rey una
              casilla y los peones hacia delante capturando en diagonal. El objetivo es dar jaque mate.
            </p>
          </div>

          <div className="py-5 space-y-1.5">
            <h2 className="text-base font-semibold text-[#f2ece2]">
              02. Doble paso de peón y captura al paso (opcional)
            </h2>
            <p className="text-sm text-[#b8ab96] leading-relaxed">
              Puedes activar o desactivar esta regla en el panel de partida. Cuando un peón está en su
              fila inicial (fila 2 para blancas, fila 4 para negras) y las dos casillas frontales quedan
              libres, puede avanzar dos casillas en un solo movimiento. Si termina junto a un peón rival,
              este puede capturarlo <em className="text-[#dfd5c5]">al paso</em> en la jugada siguiente.
            </p>
          </div>

          <div className="py-5 space-y-1.5">
            <h2 className="text-base font-semibold text-[#f2ece2]">03. Enroque adaptado 5×5 (opcional)</h2>
            <p className="text-sm text-[#b8ab96] leading-relaxed">
              Como la torre inicia en la columna <span className="font-mono text-[#f2ece2]">a</span> y el
              rey en la columna <span className="font-mono text-[#f2ece2]">e</span>, el enroque largo
              mueve el rey dos casillas hacia la torre (<span className="font-mono text-[#dfd5c5]">e1→c1</span>{' '}
              o <span className="font-mono text-[#dfd5c5]">e5→c5</span>) y la torre salta al lado opuesto
              (<span className="font-mono text-[#dfd5c5]">a1→d1</span> o{' '}
              <span className="font-mono text-[#dfd5c5]">a5→d5</span>). Se exigen las mismas condiciones
              clásicas: ninguno se ha movido, casillas intermedias vacías y el rey no está en jaque ni
              pasa por casillas atacadas.
            </p>
          </div>

          <div className="py-5 space-y-1.5">
            <h2 className="text-base font-semibold text-[#f2ece2]">04. Coronación</h2>
            <p className="text-sm text-[#b8ab96] leading-relaxed">
              Al llegar a la última fila (fila 5 para blancas, fila 1 para negras), el peón corona a dama,
              torre, alfil o caballo a tu elección. En tableros de 5×5 los peones son muy valiosos
              porque están a solo dos o tres jugadas de coronar.
            </p>
          </div>

          <div className="pt-5 space-y-1.5">
            <h2 className="text-base font-semibold text-[#f2ece2]">05. Reglas de tablas y tiempo</h2>
            <p className="text-sm text-[#b8ab96] leading-relaxed">
              Se aplican todas las reglas de empate del ajedrez moderno: rey ahogado, triple repetición de
              posición, regla de las 50 jugadas sin captura ni movimiento de peón, material insuficiente
              (rey vs rey, rey + pieza menor vs rey, o rey + alfil vs rey + alfil del mismo color) y
              tablas por acuerdo. Si se agota el reloj, gana el rival salvo que no tenga material
              suficiente para dar mate.
            </p>
          </div>
        </div>
      </div>

      {/* Jumbo 16x16 section */}
      <div className="border-t border-[#2c2620] pt-10 space-y-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono text-[#c89b54]">Variante expandida de doble ejército</p>
          <h2
            className="text-2xl sm:text-3xl font-semibold text-[#f2ece2] tracking-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Reglas de Jumbo 16×16
          </h2>
          <p className="text-[15px] text-[#b8ab96] leading-relaxed">
            Cada bando comanda 4 torres, 4 alfiles (2 claros y 2 oscuros), 4 caballos, 2 reinas,
            2 reyes reales y 16 peones en un tablero de 256 casillas sin columnas vacías.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-3">
            <div className={`board-frame-${boardTheme} rounded-xl p-2.5 max-w-[440px] mx-auto lg:mx-0`}>
              <div
                className={`grid aspect-square rounded-[5px] overflow-hidden ring-1 ring-black/60 board-theme-${boardTheme}`}
                style={{
                  gridTemplateColumns: `repeat(${JUMBO_SIZE}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${JUMBO_SIZE}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: JUMBO_SQUARES }).map((_, sq) => {
                  const r = Math.floor(sq / JUMBO_SIZE);
                  const c = sq % JUMBO_SIZE;
                  const isLight = (r + c) % 2 === 0;
                  const piece = jumboInit.board[sq];
                  return (
                    <div
                      key={sq}
                      className={`relative flex items-center justify-center ${
                        isLight ? 'sq-light' : 'sq-dark'
                      }`}
                    >
                      {c === 0 && (r === 0 || r === 15) && (
                        <span
                          className={`absolute top-0 left-0.5 text-[6px] font-mono leading-none ${
                            isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/80'
                          }`}
                        >
                          {JUMBO_RANKS[r]}
                        </span>
                      )}
                      {r === 15 && (c === 0 || c === 15) && (
                        <span
                          className={`absolute bottom-0 right-0.5 text-[6px] font-mono leading-none ${
                            isLight ? 'text-[#6e4d33]' : 'text-[#e9d9be]/80'
                          }`}
                        >
                          {JUMBO_FILES[c]}
                        </span>
                      )}
                      {piece !== 0 && (
                        <div className="w-[92%] h-[92%]">
                          <ChessPiece code={piece} pieceSet={pieceSet} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] font-mono text-[#dfd5c5] break-all max-w-[440px]">
              {JUMBO_INITIAL_FEN}
            </p>
          </div>

          <div className="lg:col-span-6 divide-y divide-[#2c2620]">
            <div className="pb-4 space-y-1.5">
              <h3 className="text-base font-semibold text-[#f2ece2]">01. Dos reyes: perder uno no termina la partida</h3>
              <p className="text-sm text-[#b8ab96] leading-relaxed">
                Mientras un bando conserve sus <span className="text-[#f2ece2] font-medium">2 reyes</span>,
                hacerle jaque mate a uno solo <span className="text-[#f2ece2] font-medium">no gana la partida</span>:
                el rival puede seguir moviendo su otro rey y sus piezas, e incluso el primer rey puede
                ser capturado.
              </p>
            </div>
            <div className="py-4 space-y-1.5">
              <h3 className="text-base font-semibold text-[#f2ece2]">02. Jaque mate al último rey</h3>
              <p className="text-sm text-[#b8ab96] leading-relaxed">
                Cuando un bando queda con <span className="text-[#f2ece2] font-medium">1 solo rey</span>,
                rigen las reglas clásicas estrictas: no puede dejar ese último rey en jaque, y la
                partida termina cuando ese último rey recibe jaque mate. Si ambos reyes están en
                jaque a la vez, la notación marca doble jaque (<span className="font-mono text-[#f2ece2]">++</span>).
              </p>
            </div>
            <div className="py-4 space-y-1.5">
              <h3 className="text-base font-semibold text-[#f2ece2]">03. Enroque en ambos flancos</h3>
              <p className="text-sm text-[#b8ab96] leading-relaxed">
                El rey izquierdo (<span className="font-mono text-[#f2ece2]">e</span>) enroca con la
                torre en <span className="font-mono text-[#f2ece2]">a</span> (rey→<span className="font-mono text-[#dfd5c5]">c</span>,
                torre→<span className="font-mono text-[#dfd5c5]">d</span>), y el rey derecho (<span className="font-mono text-[#f2ece2]">l</span>)
                con la torre en <span className="font-mono text-[#f2ece2]">p</span> (rey→<span className="font-mono text-[#dfd5c5]">n</span>,
                torre→<span className="font-mono text-[#dfd5c5]">m</span>).
              </p>
            </div>
            <div className="pt-4 space-y-1.5">
              <h3 className="text-base font-semibold text-[#f2ece2]">04. Motor de cálculo</h3>
              <p className="text-sm text-[#b8ab96] leading-relaxed">
                Fairy-Stockfish usa bitboards de 128 bits y admite hasta 12×10 casillas. Por eso en
                Jumbo 16×16 juega nuestro motor nativo C++ integrado, mientras que Mini 5×5 sigue
                soportando Fairy-Stockfish arm64 en el APK.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

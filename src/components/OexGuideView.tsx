import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface OexGuideViewProps {
  onBackToBoard: () => void;
}

const VARIANTS_INI = `[5x5chess:gardner]
maxRank = 5
maxFile = e
startFen = rnbqk/ppppp/5/PPPPP/RNBQK w - - 0 1
# Para activar enroque y doble paso clásico:
# doubleStep = true
# castling = true
# promotionRegionWhite = *5
# promotionRegionBlack = *1`;

const UCI_COMMANDS = `uci
setoption name UCI_Variant value 5x5chess
position startpos
go movetime 1000`;

export const OexGuideView: React.FC<OexGuideViewProps> = ({ onBackToBoard }) => {
  const [copiedKey, setCopiedKey] = useState<'ini' | 'uci' | null>(null);

  const handleCopy = (key: 'ini' | 'uci', text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2c2620] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-mono text-[#c89b54]">Investigación técnica · Android OEX y variantes</p>
          <h1
            className="text-3xl sm:text-4xl font-semibold text-[#f2ece2] tracking-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            ¿Qué motor OEX puede jugar 5×5?
          </h1>
          <p className="text-[15px] text-[#b8ab96] leading-relaxed">
            Resumen claro tras revisar el soporte real de los motores Android OEX (Open Exchange
            Protocol) y motores de variantes frente a{' '}
            <span className="text-[#f2ece2]">Gardner Minichess (5×5)</span>.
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

      {/* Key takeaway */}
      <div className="bg-[#1b1815] border border-[#2c2620] rounded-xl p-6 space-y-3">
        <h2 className="text-lg font-semibold text-[#f2ece2]">Conclusión principal</h2>
        <p className="text-sm text-[#dfd5c5] leading-relaxed">
          Los motores OEX clásicos de Play Store (<strong>Stockfish OEX</strong>, <strong>Komodo</strong>,{' '}
          <strong>CuckooChess</strong>, etc.) solo admiten tableros de <strong>8×8</strong>, y además la
          mayoría de interfaces Android OEX (como <em>DroidFish</em>, <em>Chessis</em> o{' '}
          <em>Analyze This</em>) tienen fijo un tablero de 8×8 y no pueden dibujar ni enviar jugadas de
          5×5.
        </p>
        <p className="text-sm text-[#b8ab96] leading-relaxed">
          El mejor motor de código abierto capaz de jugar esta variante exactamente es{' '}
          <strong className="text-[#f2ece2]">Fairy-Stockfish</strong> (derivado de Stockfish), usando el
          protocolo UCI con <span className="font-mono text-[#dfd5c5]">UCI_Variant</span> y un archivo{' '}
          <span className="font-mono text-[#dfd5c5]">variants.ini</span>.
        </p>
      </div>

      {/* Comparison table */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-[#f2ece2]">Comparativa de motores e interfaces</h2>
        <div className="overflow-x-auto border border-[#2c2620] rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#1b1815] border-b border-[#2c2620] text-[#b8ab96]">
                <th className="py-3 px-4 font-semibold">Motor / App</th>
                <th className="py-3 px-4 font-semibold">Soporta 5×5</th>
                <th className="py-3 px-4 font-semibold">Android OEX</th>
                <th className="py-3 px-4 font-semibold">Notas prácticas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26211c]">
              <tr className="bg-[#161310]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">Fairy-Stockfish</td>
                <td className="py-3.5 px-4 text-[#8fb892] font-medium">Sí (nativo)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">Limitado (vía UCI/APK)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Motor líder para variantes; define 5×5 Gardner con <span className="font-mono text-[#dfd5c5]">variants.ini</span>. Disponible también en WebAssembly.
                </td>
              </tr>
              <tr className="bg-[#13110f]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">Sjaak II</td>
                <td className="py-3.5 px-4 text-[#8fb892] font-medium">Sí (configurable)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">No oficial</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Framework clásico de variantes para XBoard / WinBoard en PC/Linux.
                </td>
              </tr>
              <tr className="bg-[#161310]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">PyChess (pychess.org)</td>
                <td className="py-3.5 px-4 text-[#8fb892] font-medium">Sí (web)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">Web / móvil</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Interfaz abierta dedicada a variantes que sí muestra tableros no 8×8 con Fairy-Stockfish.
                </td>
              </tr>
              <tr className="bg-[#13110f]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">Stockfish OEX estándar</td>
                <td className="py-3.5 px-4 text-[#d67a72] font-medium">No</td>
                <td className="py-3.5 px-4 text-[#dfd5c5]">Sí</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Solo ajedrez ortodoxo 8×8. Incompatible con posiciones de 5 columnas o 5 filas.
                </td>
              </tr>
              <tr className="bg-[#161310]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">DroidFish / Chessis</td>
                <td className="py-3.5 px-4 text-[#d67a72] font-medium">No (solo 8×8)</td>
                <td className="py-3.5 px-4 text-[#dfd5c5]">Sí (GUI)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Aunque acepten motores OEX/UCI externos, la interfaz gráfica solo renderiza tableros 8×8.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Config snippets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1815] border border-[#2c2620] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#f2ece2]">Configuración variants.ini (Fairy-Stockfish)</h3>
            <button
              type="button"
              onClick={() => handleCopy('ini', VARIANTS_INI)}
              className="flex items-center gap-1.5 text-xs text-[#c89b54] hover:text-[#d9b06b] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === 'ini' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'ini' ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <pre className="bg-[#13110f] border border-[#26211c] rounded-lg p-3.5 text-xs font-mono text-[#dfd5c5] overflow-x-auto leading-relaxed">
            {VARIANTS_INI}
          </pre>
        </div>

        <div className="bg-[#1b1815] border border-[#2c2620] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#f2ece2]">Comandos UCI para iniciar el motor</h3>
            <button
              type="button"
              onClick={() => handleCopy('uci', UCI_COMMANDS)}
              className="flex items-center gap-1.5 text-xs text-[#c89b54] hover:text-[#d9b06b] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === 'uci' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'uci' ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <pre className="bg-[#13110f] border border-[#26211c] rounded-lg p-3.5 text-xs font-mono text-[#dfd5c5] overflow-x-auto leading-relaxed">
            {UCI_COMMANDS}
          </pre>
          <p className="text-xs text-[#b8ab96] leading-relaxed">
            Dato extra: investigadores resolvieron débilmente Gardner 5×5 usando motores derivados de
            Stockfish adaptados a 25 casillas, confirmando tablas con juego óptimo.
          </p>
        </div>
      </div>

      {/* Note about this app's built-in engine */}
      <div className="border-t border-[#2c2620] pt-6 text-sm text-[#b8ab96] leading-relaxed">
        <p>
          Mientras tanto, esta aplicación incluye un <strong className="text-[#f2ece2]">motor 5×5 nativo en Web Worker</strong>{' '}
          (búsqueda Negamax alfa-beta, tabla de transposiciones, quiescencia, killer moves y tablas de
          posición propias para 5×5) que funciona directo en el navegador sin descargas, permitiendo
          partidas Humano vs Motor y Motor vs Motor con control de tiempo real.
        </p>
      </div>
    </div>
  );
};

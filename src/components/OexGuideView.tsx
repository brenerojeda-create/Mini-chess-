import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface OexGuideViewProps {
  onBackToBoard: () => void;
  fairyAvailable: boolean;
}

const VARIANTS_INI = `[gardner5x5_cc:chess]
maxRank = 5
maxFile = e
startFen = rnbqk/ppppp/5/PPPPP/RNBQK w Qq - 0 1
promotionRegionWhite = *5
promotionRegionBlack = *1
doubleStep = true
doubleStepRegionWhite = *2
doubleStepRegionBlack = *4
enPassantRegionWhite = *3
enPassantRegionBlack = *3
castling = true
castlingRank = 1
castlingKingFile = e
castlingQueensideFile = c
castlingRookQueensideFile = a`;

const UCI_COMMANDS = `uci
setoption name VariantPath value variants.ini
setoption name UCI_Variant value gardner5x5_cc
setoption name Skill Level value 20
position fen rnbqk/ppppp/5/PPPPP/RNBQK w Qq - 0 1
go movetime 1000`;

export const OexGuideView: React.FC<OexGuideViewProps> = ({ onBackToBoard, fairyAvailable }) => {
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
          <p className="text-xs font-mono text-[#c89b54]">
            {fairyAvailable
              ? 'Fairy-Stockfish arm64-v8a activo en este APK'
              : 'Listo para compilar APK con Fairy-Stockfish arm64-v8a'}
          </p>
          <h1
            className="text-3xl sm:text-4xl font-semibold text-[#f2ece2] tracking-tight"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Fairy-Stockfish en APK y motores OEX
          </h1>
          <p className="text-[15px] text-[#b8ab96] leading-relaxed">
            Este proyecto ya incluye todo lo necesario para compilar automáticamente un{' '}
            <strong className="text-[#f2ece2]">APK Android arm64-v8a</strong> con la última versión de{' '}
            <strong className="text-[#f2ece2]">Fairy-Stockfish</strong> integrada dentro de la app,
            sin depender de apps OEX externas.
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

      {/* APK pipeline overview */}
      <div className="bg-[#1b1815] border border-[#2c2620] rounded-xl p-6 space-y-3">
        <h2 className="text-lg font-semibold text-[#f2ece2]">Cómo compilar tu APK en GitHub</h2>
        <ol className="list-decimal list-inside text-sm text-[#dfd5c5] space-y-2 leading-relaxed">
          <li>Sube este repositorio a GitHub.</li>
          <li>
            En la pestaña <strong>Actions</strong> se ejecutará automáticamente el flujo{' '}
            <span className="font-mono text-[#d9b06b]">Build Android APK (Fairy-Stockfish arm64-v8a)</span>.
          </li>
          <li>
            El servidor compila la última versión de <strong>Fairy-Stockfish</strong> con Android NDK
            para <span className="font-mono">arm64-v8a</span>, empaqueta{' '}
            <span className="font-mono">variants.ini</span> y el plugin nativo Capacitor, y genera el
            archivo <span className="font-mono">Gardner-5x5-FairyStockfish-arm64.apk</span>.
          </li>
          <li>
            Descarga el artefacto del APK, instálalo en tu móvil Android y la app detectará
            automáticamente Fairy-Stockfish nativo.
          </li>
        </ol>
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
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">
                  Fairy-Stockfish (arm64 nativo)
                </td>
                <td className="py-3.5 px-4 text-[#8fb892] font-medium">Sí (integrado aquí)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">Embebido vía UCI</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Compilado desde la rama oficial más reciente; usa{' '}
                  <span className="font-mono text-[#dfd5c5]">variants.ini</span> para respetar tus
                  reglas exactas.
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
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">Stockfish OEX estándar</td>
                <td className="py-3.5 px-4 text-[#d67a72] font-medium">No</td>
                <td className="py-3.5 px-4 text-[#dfd5c5]">Sí</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Solo ajedrez ortodoxo 8×8. Incompatible con tableros 5×5.
                </td>
              </tr>
              <tr className="bg-[#13110f]">
                <td className="py-3.5 px-4 font-semibold text-[#f2ece2]">DroidFish / Chessis</td>
                <td className="py-3.5 px-4 text-[#d67a72] font-medium">No (solo 8×8)</td>
                <td className="py-3.5 px-4 text-[#dfd5c5]">Sí (GUI)</td>
                <td className="py-3.5 px-4 text-[#b8ab96]">
                  Sus tableros gráficos solo dibujan 8×8 aunque detecten motores OEX externos.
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
            <h3 className="text-sm font-semibold text-[#f2ece2]">
              Regla exacta en variants.ini
            </h3>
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
            <h3 className="text-sm font-semibold text-[#f2ece2]">Comandos UCI que usa el plugin</h3>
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
            En <span className="font-mono text-[#dfd5c5]">android-native/variants.ini</span> van
            incluidas las 4 combinaciones (con/sin enroque y con/sin doble paso) para que los
            controles de la app coincidan siempre con el motor.
          </p>
        </div>
      </div>
    </div>
  );
};

import { searchJumboBestMove } from './jumbo';
import { EngineLevelConfig, PlayStyleConfig, Position, RuleOptions } from './types';

interface JumboWorkerRequest {
  requestId: number;
  board: number[];
  turn: 'w' | 'b';
  castling: number;
  epSquare: number;
  halfMoveClock: number;
  fullMoveNumber: number;
  rules: RuleOptions;
  level: EngineLevelConfig;
  playStyle?: PlayStyleConfig;
  repetitionCounts: Record<string, number>;
  timeBudgetMs?: number;
}

self.onmessage = (event: MessageEvent<JumboWorkerRequest>) => {
  const data = event.data;
  const pos: Position = {
    board: Int8Array.from(data.board),
    turn: data.turn,
    castling: data.castling,
    epSquare: data.epSquare,
    halfMoveClock: data.halfMoveClock,
    fullMoveNumber: data.fullMoveNumber,
  };

  const result = searchJumboBestMove(
    pos,
    data.rules,
    data.level,
    data.repetitionCounts,
    data.timeBudgetMs,
    data.playStyle,
  );

  self.postMessage({
    requestId: data.requestId,
    result,
  });
};

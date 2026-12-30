import { searchBestMove } from './ai';
import { EngineLevelConfig, PlayStyleConfig, Position, RuleOptions } from './types';

interface WorkerRequest {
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

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  const pos: Position = {
    board: Int8Array.from(data.board),
    turn: data.turn,
    castling: data.castling,
    epSquare: data.epSquare,
    halfMoveClock: data.halfMoveClock,
    fullMoveNumber: data.fullMoveNumber,
  };

  const result = searchBestMove(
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

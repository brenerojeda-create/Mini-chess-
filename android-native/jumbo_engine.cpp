// JumboEngine 1.2 — Native C++17 UCI engine for Jumbo 16x16 True Dual-King Chess
// Architecture: Incremental make/unmake, 64-bit lockless Zobrist TT (16..512 MB),
// Lazy SMP (1..4 threads), PVS, Aspiration Windows, Null-Move Pruning, LMR,
// Check Extensions, Killer & History heuristics, Quiescence, Dual-King Safety Eval.
//
// Starting setup (edge-to-edge files a..p, 4R 4N 4B 2Q 2K + 16P per side):
//   rnbqkbnrrnbkqbnr/pppppppppppppppp/16/.../16/PPPPPPPPPPPPPPPP/RNBQKBNRRNBKQBNR w KQkq - 0 1
// True Dual-King rule: BOTH kings must be defeated to win.
//   - While a side has 2 kings, losing/checking 1 king does NOT end the game and capturing the 1st enemy king is legal.
//   - Once a side is down to 1 king, classic check legality applies and checkmating that final king wins the game.
// Castling:
//   Left wing:  King e (4) <-> Rook a (0) -> King c (2), Rook d (3)
//   Right wing: King l (11) <-> Rook p (15) -> King n (13), Rook m (12)

#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

namespace {

constexpr int BOARD_DIM = 16;
constexpr int NUM_SQ = 256;
constexpr int MAX_PLY = 64;
constexpr int MAX_MOVES = 640;

constexpr int EMPTY = 0;
constexpr int W_PAWN = 1, W_KNIGHT = 2, W_BISHOP = 3, W_ROOK = 4, W_QUEEN = 5, W_KING = 6;
constexpr int B_PAWN = -1, B_KNIGHT = -2, B_BISHOP = -3, B_ROOK = -4, B_QUEEN = -5, B_KING = -6;

constexpr uint8_t CASTLE_WL = 1;
constexpr uint8_t CASTLE_WR = 2;
constexpr uint8_t CASTLE_BL = 4;
constexpr uint8_t CASTLE_BR = 8;

constexpr int INF = 32000;
constexpr int MATE_SCORE = 30000;

constexpr int PIECE_VAL[7] = {0, 100, 325, 355, 540, 990, 1400};
constexpr int PIECE_EG_VAL[7] = {0, 115, 305, 345, 560, 1010, 1600};
constexpr int DOUBLE_KING_BONUS = 250;

constexpr int FLAG_EXACT = 0;
constexpr int FLAG_LOWER = 1;
constexpr int FLAG_UPPER = 2;

constexpr int KNIGHT_DR[8] = {-2, -2, -1, -1, 1, 1, 2, 2};
constexpr int KNIGHT_DC[8] = {-1, 1, -2, 2, -2, 2, -1, 1};
constexpr int BISHOP_DR[4] = {-1, -1, 1, 1};
constexpr int BISHOP_DC[4] = {-1, 1, -1, 1};
constexpr int ROOK_DR[4] = {-1, 1, 0, 0};
constexpr int ROOK_DC[4] = {0, 0, -1, 1};
constexpr int KING_DR[8] = {-1, -1, -1, 0, 0, 1, 1, 1};
constexpr int KING_DC[8] = {-1, 0, 1, -1, 1, -1, 0, 1};

constexpr char PIECE_CHARS[7] = {' ', 'p', 'n', 'b', 'r', 'q', 'k'};
constexpr const char* START_FEN =
    "rnbqkbnrrnbkqbnr/pppppppppppppppp/16/16/16/16/16/16/16/16/16/16/16/16/PPPPPPPPPPPPPPPP/RNBQKBNRRNBKQBNR w KQkq - 0 1";

// Compact 32-bit encoded move
// bits 0..8   : from (0..323)
// bits 9..17  : to (0..323)
// bits 18..20 : promo piece abs (0 or 2..5)
// bits 21     : isCastle
// bits 22     : isEnPassant
// bits 23     : isDoubleStep
struct Move {
    uint32_t v = 0;
    Move() = default;
    explicit Move(uint32_t raw) : v(raw) {}
    Move(int from, int to, int promo = 0, bool castle = false, bool ep = false, bool dbl = false) {
        v = uint32_t(from & 0x1FF)
          | (uint32_t(to & 0x1FF) << 9)
          | (uint32_t(promo & 0x7) << 18)
          | (castle ? (1u << 21) : 0u)
          | (ep ? (1u << 22) : 0u)
          | (dbl ? (1u << 23) : 0u);
    }
    int from() const { return int(v & 0x1FF); }
    int to() const { return int((v >> 9) & 0x1FF); }
    int promo() const { return int((v >> 18) & 0x7); }
    bool isCastle() const { return (v & (1u << 21)) != 0; }
    bool isEp() const { return (v & (1u << 22)) != 0; }
    bool isDouble() const { return (v & (1u << 23)) != 0; }
    bool operator==(const Move& o) const { return v == o.v; }
    bool operator!=(const Move& o) const { return v != o.v; }
};

struct Undo {
    int8_t captured;
    uint8_t castling;
    int16_t epSquare;
    int16_t halfMove;
    int16_t fullMove;
    int16_t kings[2][2];
    uint64_t hash;
    int8_t movedPiece;
};

// Zobrist tables
uint64_t zPiece[13][NUM_SQ];
uint64_t zCastle[16];
uint64_t zEp[BOARD_DIM + 1];
uint64_t zSide;

// Piece-square tables [color 0=W,1=B][piece 1..6][sq]
int pstMg[2][7][NUM_SQ];
int pstEg[2][7][NUM_SQ];

static uint64_t splitmix64(uint64_t& x) {
    uint64_t z = (x += 0x9e3779b97f4a7c15ULL);
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return z ^ (z >> 31);
}

void initTables() {
    uint64_t seed = 0x1818D00BC0FFEEULL;
    for (int p = 0; p < 13; ++p)
        for (int s = 0; s < NUM_SQ; ++s)
            zPiece[p][s] = splitmix64(seed);
    for (int c = 0; c < 16; ++c) zCastle[c] = splitmix64(seed);
    for (int e = 0; e <= BOARD_DIM; ++e) zEp[e] = splitmix64(seed);
    zSide = splitmix64(seed);

    for (int r = 0; r < BOARD_DIM; ++r) {
        for (int c = 0; c < BOARD_DIM; ++c) {
            int sq = r * BOARD_DIM + c;
            int wAdv = 15 - r;
            int bAdv = r;
            double dc = std::abs(c - 7.5);
            double drW = std::abs(r - 7.5);
            int center = int(std::max(0.0, 14.0 - (dc + drW)));
            int edgePen = (c == 0 || c == 15) ? -12 : 0;

            // Pawns: advance + center + passed potential
            pstMg[0][1][sq] = wAdv * 7 + center * 2 + (wAdv >= 10 ? (wAdv - 9) * 18 : 0);
            pstEg[0][1][sq] = wAdv * 12 + (wAdv >= 9 ? (wAdv - 8) * 28 : 0);
            pstMg[1][1][sq] = bAdv * 7 + center * 2 + (bAdv >= 10 ? (bAdv - 9) * 18 : 0);
            pstEg[1][1][sq] = bAdv * 12 + (bAdv >= 9 ? (bAdv - 8) * 28 : 0);

            // Knights: strong central outposts, avoid edges
            int kn = center * 4 + edgePen;
            pstMg[0][2][sq] = kn; pstEg[0][2][sq] = center * 3 + edgePen;
            pstMg[1][2][sq] = kn; pstEg[1][2][sq] = center * 3 + edgePen;

            // Bishops: long diagonals near center
            int diag = int(std::max(0.0, 11.0 - std::abs(dc - drW) * 2.0));
            pstMg[0][3][sq] = center * 3 + diag * 2;
            pstEg[0][3][sq] = center * 3 + diag * 2;
            pstMg[1][3][sq] = pstMg[0][3][sq];
            pstEg[1][3][sq] = pstEg[0][3][sq];

            // Rooks: advance toward 15th rank + central files
            int rCent = int(std::max(0.0, 7.5 - dc));
            pstMg[0][4][sq] = wAdv * 2 + rCent * 2 + (wAdv == 14 ? 26 : 0);
            pstEg[0][4][sq] = wAdv * 3 + rCent * 2 + (wAdv == 14 ? 30 : 0);
            pstMg[1][4][sq] = bAdv * 2 + rCent * 2 + (bAdv == 14 ? 26 : 0);
            pstEg[1][4][sq] = bAdv * 3 + rCent * 2 + (bAdv == 14 ? 30 : 0);

            // Queens: active centralization, slightly conservative early
            pstMg[0][5][sq] = center * 2;
            pstEg[0][5][sq] = center * 3;
            pstMg[1][5][sq] = center * 2;
            pstEg[1][5][sq] = center * 3;

            // Kings: MG tucked on back ranks in wings; EG centralized
            int wWing = (c >= 1 && c <= 5) || (c >= 10 && c <= 14) ? 18 : 0;
            pstMg[0][6][sq] = -wAdv * 12 + wWing;
            pstEg[0][6][sq] = center * 4;
            pstMg[1][6][sq] = -bAdv * 12 + wWing;
            pstEg[1][6][sq] = center * 4;
        }
    }
}

// Lockless XOR-verified Zobrist Transposition Table
struct TTEntry {
    uint64_t keyXor;
    uint64_t data;
};

struct TTDecoded {
    uint32_t move;
    int16_t score;
    int8_t depth;
    uint8_t flag;
};

class TranspositionTable {
public:
    std::vector<TTEntry> table;
    size_t mask = 0;

    void resizeMb(int mb) {
        int clamped = std::max(16, std::min(512, mb));
        size_t bytes = size_t(clamped) * 1024ULL * 1024ULL;
        size_t count = 1;
        while ((count * 2) * sizeof(TTEntry) <= bytes) {
            count *= 2;
        }
        table.assign(count, {0, 0});
        mask = count - 1;
    }

    void clear() {
        std::fill(table.begin(), table.end(), TTEntry{0, 0});
    }

    bool probe(uint64_t hash, TTDecoded& out) const {
        if (table.empty()) return false;
        const TTEntry& e = table[hash & mask];
        uint64_t d = e.data;
        if ((e.keyXor ^ d) != hash) return false;
        out.move = uint32_t(d & 0xFFFFFFFFULL);
        out.score = int16_t((d >> 32) & 0xFFFFULL);
        out.depth = int8_t((d >> 48) & 0xFFULL);
        out.flag = uint8_t((d >> 56) & 0xFFULL);
        return true;
    }

    void store(uint64_t hash, uint32_t move, int score, int depth, int flag) {
        if (table.empty()) return;
        size_t idx = hash & mask;
        TTEntry& e = table[idx];
        uint64_t oldD = e.data;
        int oldDepth = int8_t((oldD >> 48) & 0xFFULL);
        if ((e.keyXor ^ oldD) == hash && oldDepth > depth + 1 && flag != FLAG_EXACT) {
            return;
        }
        uint64_t d = uint64_t(move)
                   | (uint64_t(uint16_t(int16_t(score))) << 32)
                   | (uint64_t(uint8_t(int8_t(depth))) << 48)
                   | (uint64_t(uint8_t(flag)) << 56);
        e.data = d;
        e.keyXor = hash ^ d;
    }
};

TranspositionTable TT;
std::atomic<bool> gStop{false};
std::atomic<uint64_t> gNodes{0};
int gContempt = 0;
int gHashMb = 256;
int gThreads = 2;

static inline int pieceIndex(int8_t p) { return int(p) + 6; }

static std::string sqToUci(int sq) {
    int r = sq / BOARD_DIM;
    int c = sq % BOARD_DIM;
    return std::string(1, char('a' + c)) + std::to_string(BOARD_DIM - r);
}

static int uciToSq(const std::string& s) {
    if (s.size() < 2) return -1;
    int c = s[0] - 'a';
    if (c < 0 || c >= BOARD_DIM) return -1;
    int rank = std::atoi(s.c_str() + 1);
    if (rank < 1 || rank > BOARD_DIM) return -1;
    return (BOARD_DIM - rank) * BOARD_DIM + c;
}

static std::string moveToUci(Move m) {
    if (m.v == 0) return "0000";
    std::string out = sqToUci(m.from()) + sqToUci(m.to());
    if (m.promo()) out += PIECE_CHARS[m.promo()];
    return out;
}

struct Position {
    int8_t board[NUM_SQ];
    int turn = 0; // 0 = White, 1 = Black
    uint8_t castling = 0;
    int epSquare = -1;
    int halfMove = 0;
    int fullMove = 1;
    int kings[2][2];
    uint64_t hash = 0;
    std::vector<uint64_t> repStack;

    void recomputeHash() {
        hash = 0;
        int kCnt[2] = {0, 0};
        kings[0][0] = kings[0][1] = kings[1][0] = kings[1][1] = -1;
        for (int s = 0; s < NUM_SQ; ++s) {
            int8_t p = board[s];
            if (p != EMPTY) {
                hash ^= zPiece[pieceIndex(p)][s];
                if (p == W_KING && kCnt[0] < 2) kings[0][kCnt[0]++] = s;
                if (p == B_KING && kCnt[1] < 2) kings[1][kCnt[1]++] = s;
            }
        }
        hash ^= zCastle[castling & 15];
        int epFile = (epSquare >= 0) ? (epSquare % BOARD_DIM) : BOARD_DIM;
        hash ^= zEp[epFile];
        if (turn == 1) hash ^= zSide;
    }

    void setFen(const std::string& fen) {
        std::memset(board, 0, sizeof(board));
        repStack.clear();
        std::istringstream iss(fen);
        std::string placement, stm, cast, ep;
        halfMove = 0;
        fullMove = 1;
        iss >> placement >> stm >> cast >> ep >> halfMove >> fullMove;
        if (fullMove < 1) fullMove = 1;

        int r = 0, c = 0;
        for (size_t i = 0; i < placement.size() && r < BOARD_DIM; ++i) {
            char ch = placement[i];
            if (ch == '/') {
                r++; c = 0;
            } else if (ch >= '0' && ch <= '9') {
                int num = ch - '0';
                while (i + 1 < placement.size() && placement[i + 1] >= '0' && placement[i + 1] <= '9') {
                    num = num * 10 + (placement[++i] - '0');
                }
                c += num;
            } else {
                int8_t p = 0;
                switch (ch) {
                    case 'P': p = W_PAWN; break; case 'p': p = B_PAWN; break;
                    case 'N': p = W_KNIGHT; break; case 'n': p = B_KNIGHT; break;
                    case 'B': p = W_BISHOP; break; case 'b': p = B_BISHOP; break;
                    case 'R': p = W_ROOK; break; case 'r': p = B_ROOK; break;
                    case 'Q': p = W_QUEEN; break; case 'q': p = B_QUEEN; break;
                    case 'K': p = W_KING; break; case 'k': p = B_KING; break;
                }
                if (c < BOARD_DIM) board[r * BOARD_DIM + c] = p;
                c++;
            }
        }
        turn = (stm == "b") ? 1 : 0;
        castling = 0;
        for (char ch : cast) {
            if (ch == 'Q') castling |= CASTLE_WL;
            if (ch == 'K') castling |= CASTLE_WR;
            if (ch == 'q') castling |= CASTLE_BL;
            if (ch == 'k') castling |= CASTLE_BR;
        }
        epSquare = (ep != "-" && ep.size() >= 2) ? uciToSq(ep) : -1;
        recomputeHash();
        repStack.push_back(hash);
    }

    bool isSquareAttacked(int sq, int bySide) const {
        int r = sq / BOARD_DIM;
        int c = sq % BOARD_DIM;
        int sign = bySide == 0 ? 1 : -1;

        // Pawns
        int pawnRow = (bySide == 0) ? r + 1 : r - 1;
        if (pawnRow >= 0 && pawnRow < BOARD_DIM) {
            int8_t enemyP = int8_t(sign * 1);
            if (c > 0 && board[pawnRow * BOARD_DIM + c - 1] == enemyP) return true;
            if (c < BOARD_DIM - 1 && board[pawnRow * BOARD_DIM + c + 1] == enemyP) return true;
        }

        // Knights
        int8_t enemyN = int8_t(sign * 2);
        for (int i = 0; i < 8; ++i) {
            int nr = r + KNIGHT_DR[i], nc = c + KNIGHT_DC[i];
            if (nr >= 0 && nr < BOARD_DIM && nc >= 0 && nc < BOARD_DIM) {
                if (board[nr * BOARD_DIM + nc] == enemyN) return true;
            }
        }

        // Kings
        int8_t enemyK = int8_t(sign * 6);
        for (int i = 0; i < 8; ++i) {
            int nr = r + KING_DR[i], nc = c + KING_DC[i];
            if (nr >= 0 && nr < BOARD_DIM && nc >= 0 && nc < BOARD_DIM) {
                if (board[nr * BOARD_DIM + nc] == enemyK) return true;
            }
        }

        // Bishops / Queens
        int8_t enemyB = int8_t(sign * 3), enemyQ = int8_t(sign * 5);
        for (int d = 0; d < 4; ++d) {
            int nr = r + BISHOP_DR[d], nc = c + BISHOP_DC[d];
            while (nr >= 0 && nr < BOARD_DIM && nc >= 0 && nc < BOARD_DIM) {
                int8_t p = board[nr * BOARD_DIM + nc];
                if (p != EMPTY) {
                    if (p == enemyB || p == enemyQ) return true;
                    break;
                }
                nr += BISHOP_DR[d]; nc += BISHOP_DC[d];
            }
        }

        // Rooks / Queens
        int8_t enemyR = int8_t(sign * 4);
        for (int d = 0; d < 4; ++d) {
            int nr = r + ROOK_DR[d], nc = c + ROOK_DC[d];
            while (nr >= 0 && nr < BOARD_DIM && nc >= 0 && nc < BOARD_DIM) {
                int8_t p = board[nr * BOARD_DIM + nc];
                if (p != EMPTY) {
                    if (p == enemyR || p == enemyQ) return true;
                    break;
                }
                nr += ROOK_DR[d]; nc += ROOK_DC[d];
            }
        }
        return false;
    }

    int kingCount(int side) const {
        return (kings[side][0] >= 0 ? 1 : 0) + (kings[side][1] >= 0 ? 1 : 0);
    }

    bool inCheck(int side) const {
        int opp = side ^ 1;
        for (int i = 0; i < 2; ++i) {
            int kSq = kings[side][i];
            if (kSq >= 0 && isSquareAttacked(kSq, opp)) return true;
        }
        return false;
    }

    bool makeMove(Move m, Undo& u) {
        int from = m.from(), to = m.to();
        int8_t p = board[from];
        int side = turn;
        int opp = side ^ 1;
        int sign = side == 0 ? 1 : -1;

        u.captured = board[to];
        u.castling = castling;
        u.epSquare = int16_t(epSquare);
        u.halfMove = int16_t(halfMove);
        u.fullMove = int16_t(fullMove);
        u.hash = hash;
        u.movedPiece = p;
        std::memcpy(u.kings, kings, sizeof(kings));

        // Update hash: old castle/ep/side
        hash ^= zCastle[castling & 15];
        hash ^= zEp[epSquare >= 0 ? (epSquare % BOARD_DIM) : BOARD_DIM];

        board[from] = EMPTY;
        hash ^= zPiece[pieceIndex(p)][from];

        if (m.isEp()) {
            int capSq = to + (side == 0 ? BOARD_DIM : -BOARD_DIM);
            u.captured = board[capSq];
            hash ^= zPiece[pieceIndex(board[capSq])][capSq];
            board[capSq] = EMPTY;
        } else if (u.captured != EMPTY) {
            hash ^= zPiece[pieceIndex(u.captured)][to];
        }

        int8_t placed = m.promo() ? int8_t(sign * m.promo()) : p;
        board[to] = placed;
        hash ^= zPiece[pieceIndex(placed)][to];

        if (std::abs(u.captured) == 6) {
            for (int i = 0; i < 2; ++i) {
                if (kings[opp][i] == to) kings[opp][i] = -1;
            }
        }

        if (std::abs(p) == 6) {
            for (int i = 0; i < 2; ++i) {
                if (kings[side][i] == from) kings[side][i] = to;
            }
        }

        // Castling rook shift
        if (m.isCastle()) {
            int r = from / BOARD_DIM;
            int toC = to % BOARD_DIM;
            int rFrom = (toC == 2) ? (r * BOARD_DIM + 0) : (r * BOARD_DIM + 15);
            int rTo = (toC == 2) ? (r * BOARD_DIM + 3) : (r * BOARD_DIM + 12);
            int8_t rook = board[rFrom];
            hash ^= zPiece[pieceIndex(rook)][rFrom];
            hash ^= zPiece[pieceIndex(rook)][rTo];
            board[rFrom] = EMPTY;
            board[rTo] = rook;
        }

        // Update castling rights
        if (from == 15 * BOARD_DIM + 4 || from == 15 * BOARD_DIM + 0 || to == 15 * BOARD_DIM + 0) castling &= ~CASTLE_WL;
        if (from == 15 * BOARD_DIM + 11 || from == 15 * BOARD_DIM + 15 || to == 15 * BOARD_DIM + 15) castling &= ~CASTLE_WR;
        if (from == 0 * BOARD_DIM + 4 || from == 0 * BOARD_DIM + 0 || to == 0 * BOARD_DIM + 0) castling &= ~CASTLE_BL;
        if (from == 0 * BOARD_DIM + 11 || from == 0 * BOARD_DIM + 15 || to == 0 * BOARD_DIM + 15) castling &= ~CASTLE_BR;

        epSquare = -1;
        if (m.isDouble()) {
            int mid = (from + to) / 2;
            int landR = to / BOARD_DIM, landC = to % BOARD_DIM;
            int8_t enemyP = int8_t(-sign);
            bool adj = (landC > 0 && board[landR * BOARD_DIM + landC - 1] == enemyP)
                    || (landC < BOARD_DIM - 1 && board[landR * BOARD_DIM + landC + 1] == enemyP);
            if (adj) epSquare = mid;
        }

        halfMove = (std::abs(p) == 1 || u.captured != EMPTY) ? 0 : halfMove + 1;
        if (side == 1) fullMove++;
        hash ^= zCastle[castling & 15];
        hash ^= zEp[epSquare >= 0 ? (epSquare % BOARD_DIM) : BOARD_DIM];
        turn = opp;
        hash ^= zSide;

        // True Dual-King rule:
        // - If side still has 2 kings, leaving 1 king attacked is legal (only losing the 1st king).
        // - If side has only 1 king left, strict classic check legality applies.
        if (kingCount(side) == 1 && inCheck(side)) {
            unmakeMove(m, u);
            return false;
        }
        repStack.push_back(hash);
        return true;
    }

    void unmakeMove(Move m, const Undo& u) {
        if (!repStack.empty() && repStack.back() == hash) repStack.pop_back();
        int side = turn ^ 1;
        turn = side;
        int from = m.from(), to = m.to();
        board[from] = u.movedPiece;

        if (m.isEp()) {
            board[to] = EMPTY;
            int capSq = to + (side == 0 ? BOARD_DIM : -BOARD_DIM);
            board[capSq] = u.captured;
        } else {
            board[to] = u.captured;
        }

        if (m.isCastle()) {
            int r = from / BOARD_DIM;
            int toC = to % BOARD_DIM;
            int rFrom = (toC == 2) ? (r * BOARD_DIM + 0) : (r * BOARD_DIM + 15);
            int rTo = (toC == 2) ? (r * BOARD_DIM + 3) : (r * BOARD_DIM + 12);
            board[rFrom] = board[rTo];
            board[rTo] = EMPTY;
        }

        castling = u.castling;
        epSquare = u.epSquare;
        halfMove = u.halfMove;
        fullMove = u.fullMove;
        hash = u.hash;
        std::memcpy(kings, u.kings, sizeof(kings));
    }

    bool isRepetition() const {
        int lim = std::max(0, int(repStack.size()) - 1 - halfMove);
        for (int i = int(repStack.size()) - 3; i >= lim; i -= 2) {
            if (repStack[i] == hash) return true;
        }
        return false;
    }

    int genPseudo(Move* list, bool capturesOnly = false) const {
        int n = 0;
        int side = turn;
        int opp = side ^ 1;
        int sign = side == 0 ? 1 : -1;
        bool canCapEnemyKing = (kingCount(opp) >= 2);
        int pDir = side == 0 ? -1 : 1;
        int pStart = side == 0 ? 14 : 1;
        int pPromo = side == 0 ? 0 : 15;

        for (int sq = 0; sq < NUM_SQ; ++sq) {
            int8_t p = board[sq];
            if (p * sign <= 0) continue;
            int t = std::abs(p);
            int r = sq / BOARD_DIM, c = sq % BOARD_DIM;

            if (t == 1) {
                int nr = r + pDir;
                if (nr >= 0 && nr < BOARD_DIM) {
                    int fwd = nr * BOARD_DIM + c;
                    if (board[fwd] == EMPTY) {
                        if (nr == pPromo) {
                            list[n++] = Move(sq, fwd, 5);
                            if (!capturesOnly) {
                                list[n++] = Move(sq, fwd, 4);
                                list[n++] = Move(sq, fwd, 3);
                                list[n++] = Move(sq, fwd, 2);
                            }
                        } else if (!capturesOnly) {
                            list[n++] = Move(sq, fwd);
                            if (r == pStart) {
                                int nr2 = r + 2 * pDir;
                                int fwd2 = nr2 * BOARD_DIM + c;
                                if (board[fwd2] == EMPTY) {
                                    list[n++] = Move(sq, fwd2, 0, false, false, true);
                                }
                            }
                        }
                    }
                    // Captures + EP
                    for (int dc : {-1, 1}) {
                        int nc = c + dc;
                        if (nc < 0 || nc >= BOARD_DIM) continue;
                        int capSq = nr * BOARD_DIM + nc;
                        int8_t tgt = board[capSq];
                        if (tgt * sign < 0 && (canCapEnemyKing || std::abs(tgt) != 6)) {
                            if (nr == pPromo) {
                                list[n++] = Move(sq, capSq, 5);
                                if (!capturesOnly) {
                                    list[n++] = Move(sq, capSq, 4);
                                    list[n++] = Move(sq, capSq, 3);
                                    list[n++] = Move(sq, capSq, 2);
                                }
                            } else {
                                list[n++] = Move(sq, capSq);
                            }
                        } else if (capSq == epSquare) {
                            list[n++] = Move(sq, capSq, 0, false, true, false);
                        }
                    }
                }
            } else if (t == 2) {
                for (int i = 0; i < 8; ++i) {
                    int nr = r + KNIGHT_DR[i], nc = c + KNIGHT_DC[i];
                    if (nr < 0 || nr >= BOARD_DIM || nc < 0 || nc >= BOARD_DIM) continue;
                    int dst = nr * BOARD_DIM + nc;
                    int8_t tgt = board[dst];
                    if (tgt * sign > 0 || (!canCapEnemyKing && std::abs(tgt) == 6)) continue;
                    if (capturesOnly && tgt == EMPTY) continue;
                    list[n++] = Move(sq, dst);
                }
            } else if (t == 3 || t == 4 || t == 5) {
                auto slide = [&](const int* dr, const int* dc, int cnt) {
                    for (int d = 0; d < cnt; ++d) {
                        int nr = r + dr[d], nc = c + dc[d];
                        while (nr >= 0 && nr < BOARD_DIM && nc >= 0 && nc < BOARD_DIM) {
                            int dst = nr * BOARD_DIM + nc;
                            int8_t tgt = board[dst];
                            if (tgt == EMPTY) {
                                if (!capturesOnly) list[n++] = Move(sq, dst);
                            } else {
                                if (tgt * sign < 0 && (canCapEnemyKing || std::abs(tgt) != 6)) list[n++] = Move(sq, dst);
                                break;
                            }
                            nr += dr[d]; nc += dc[d];
                        }
                    }
                };
                if (t == 3 || t == 5) slide(BISHOP_DR, BISHOP_DC, 4);
                if (t == 4 || t == 5) slide(ROOK_DR, ROOK_DC, 4);
            } else if (t == 6) {
                for (int i = 0; i < 8; ++i) {
                    int nr = r + KING_DR[i], nc = c + KING_DC[i];
                    if (nr < 0 || nr >= BOARD_DIM || nc < 0 || nc >= BOARD_DIM) continue;
                    int dst = nr * BOARD_DIM + nc;
                    int8_t tgt = board[dst];
                    if (tgt * sign > 0 || (!canCapEnemyKing && std::abs(tgt) == 6)) continue;
                    if (capturesOnly && tgt == EMPTY) continue;
                    list[n++] = Move(sq, dst);
                }
                if (!capturesOnly) {
                    int backR = side == 0 ? 15 : 0;
                    uint8_t leftBit = side == 0 ? CASTLE_WL : CASTLE_BL;
                    uint8_t rightBit = side == 0 ? CASTLE_WR : CASTLE_BR;
                    int8_t myR = int8_t(sign * 4);

                    if ((castling & leftBit) && r == backR && c == 4 &&
                        board[backR * BOARD_DIM + 0] == myR &&
                        board[backR * BOARD_DIM + 1] == EMPTY &&
                        board[backR * BOARD_DIM + 2] == EMPTY &&
                        board[backR * BOARD_DIM + 3] == EMPTY &&
                        !isSquareAttacked(backR * BOARD_DIM + 4, opp) &&
                        !isSquareAttacked(backR * BOARD_DIM + 3, opp) &&
                        !isSquareAttacked(backR * BOARD_DIM + 2, opp)) {
                        list[n++] = Move(sq, backR * BOARD_DIM + 2, 0, true);
                    }
                    if ((castling & rightBit) && r == backR && c == 11 &&
                        board[backR * BOARD_DIM + 15] == myR &&
                        board[backR * BOARD_DIM + 12] == EMPTY &&
                        board[backR * BOARD_DIM + 13] == EMPTY &&
                        board[backR * BOARD_DIM + 14] == EMPTY &&
                        !isSquareAttacked(backR * BOARD_DIM + 11, opp) &&
                        !isSquareAttacked(backR * BOARD_DIM + 12, opp) &&
                        !isSquareAttacked(backR * BOARD_DIM + 13, opp)) {
                        list[n++] = Move(sq, backR * BOARD_DIM + 13, 0, true);
                    }
                }
            }
        }
        return n;
    }

    int evaluate() const {
        int wk = kingCount(0);
        int bk = kingCount(1);
        if (wk == 0) return (turn == 0) ? -MATE_SCORE + 50 : MATE_SCORE - 50;
        if (bk == 0) return (turn == 1) ? -MATE_SCORE + 50 : MATE_SCORE - 50;

        int mg = 0, eg = 0, phase = 0;
        int wBish = 0, bBish = 0;
        int wPawnsFile[BOARD_DIM] = {0};
        int bPawnsFile[BOARD_DIM] = {0};

        for (int s = 0; s < NUM_SQ; ++s) {
            int8_t p = board[s];
            if (p == EMPTY) continue;
            int t = std::abs(p);
            int c = s % BOARD_DIM;
            if (p > 0) {
                mg += PIECE_VAL[t] + pstMg[0][t][s];
                eg += PIECE_EG_VAL[t] + pstEg[0][t][s];
                if (t == 1) wPawnsFile[c]++;
                if (t == 3) wBish++;
            } else {
                mg -= PIECE_VAL[t] + pstMg[1][t][s];
                eg -= PIECE_EG_VAL[t] + pstEg[1][t][s];
                if (t == 1) bPawnsFile[c]++;
                if (t == 3) bBish++;
            }
            if (t == 2 || t == 3) phase += 1;
            else if (t == 4) phase += 2;
            else if (t == 5) phase += 4;
        }

        // Bishop pair bonuses (scaled for 4 bishops)
        if (wBish >= 2) { mg += 38; eg += 52; }
        if (wBish >= 3) { mg += 22; eg += 30; }
        if (bBish >= 2) { mg -= 38; eg -= 52; }
        if (bBish >= 3) { mg -= 22; eg -= 30; }

        // Open/semi-open rook files + independent dual-king pawn shields
        for (int side = 0; side < 2; ++side) {
            int sign = side == 0 ? 1 : -1;
            int shieldDir = side == 0 ? -1 : 1;
            int shieldBonus = 0;
            for (int k = 0; k < 2; ++k) {
                int kSq = kings[side][k];
                if (kSq < 0) continue;
                int kr = kSq / BOARD_DIM, kc = kSq % BOARD_DIM;
                int pr = kr + shieldDir;
                if (pr >= 0 && pr < BOARD_DIM) {
                    for (int dc = -1; dc <= 1; ++dc) {
                        int nc = kc + dc;
                        if (nc >= 0 && nc < BOARD_DIM) {
                            if (board[pr * BOARD_DIM + nc] == int8_t(sign * 1)) shieldBonus += 14;
                            else shieldBonus -= 8;
                        }
                    }
                }
            }
            mg += sign * shieldBonus;
        }

        // Rook open file bonus
        for (int s = 0; s < NUM_SQ; ++s) {
            int8_t p = board[s];
            if (p == W_ROOK) {
                int c = s % BOARD_DIM;
                if (wPawnsFile[c] == 0) {
                    int b = bPawnsFile[c] == 0 ? 28 : 14;
                    mg += b; eg += b;
                }
            } else if (p == B_ROOK) {
                int c = s % BOARD_DIM;
                if (bPawnsFile[c] == 0) {
                    int b = wPawnsFile[c] == 0 ? 28 : 14;
                    mg -= b; eg -= b;
                }
            }
        }

        // Reward keeping BOTH royal kings alive (strong safety buffer against losing the first king)
        if (wk >= 2) { mg += DOUBLE_KING_BONUS; eg += DOUBLE_KING_BONUS; }
        if (bk >= 2) { mg -= DOUBLE_KING_BONUS; eg -= DOUBLE_KING_BONUS; }

        int maxPhase = 48;
        int mgW = std::min(phase, maxPhase);
        int egW = maxPhase - mgW;
        int score = (mg * mgW + eg * egW) / maxPhase;
        score += (turn == 0 ? 14 : -14);
        return (turn == 0 ? score : -score) + gContempt / 4;
    }
};

struct SearchWorker {
    int threadId = 0;
    uint32_t killers[MAX_PLY][2] = {};
    int history[2][NUM_SQ][NUM_SQ] = {};
    uint64_t localNodes = 0;
    std::chrono::steady_clock::time_point deadline;
    bool timeLimited = true;
    std::atomic<bool>* stopFlag = &gStop;

    void checkTime() {
        if ((localNodes & 1023ULL) == 0) {
            if (timeLimited && std::chrono::steady_clock::now() >= deadline) {
                stopFlag->store(true, std::memory_order_relaxed);
            }
        }
    }

    int scoreMove(const Position& pos, Move m, uint32_t ttMove, int ply) const {
        if (m.v == ttMove && ttMove != 0) return 10000000;
        if (m.promo()) return 9000000 + m.promo() * 100;
        int8_t cap = m.isEp() ? int8_t(1) : pos.board[m.to()];
        if (cap != EMPTY) {
            int atk = std::abs(pos.board[m.from()]);
            return 8000000 + PIECE_VAL[std::abs(cap)] * 16 - PIECE_VAL[atk];
        }
        if (ply < MAX_PLY) {
            if (m.v == killers[ply][0]) return 7000000;
            if (m.v == killers[ply][1]) return 6900000;
        }
        if (m.isCastle()) return 6500000;
        return history[pos.turn][m.from()][m.to()];
    }

    int quiesce(Position& pos, int alpha, int beta, int qPly) {
        localNodes++;
        checkTime();
        if (stopFlag->load(std::memory_order_relaxed)) return 0;

        int standPat = pos.evaluate();
        if (standPat >= beta) return beta;
        if (standPat > alpha) alpha = standPat;
        if (qPly <= 0) return standPat;

        Move list[MAX_MOVES];
        int n = pos.genPseudo(list, true);
        int scores[MAX_MOVES];
        for (int i = 0; i < n; ++i) scores[i] = scoreMove(pos, list[i], 0, MAX_PLY - 1);

        for (int i = 0; i < n; ++i) {
            int bestIdx = i;
            for (int j = i + 1; j < n; ++j) if (scores[j] > scores[bestIdx]) bestIdx = j;
            std::swap(list[i], list[bestIdx]);
            std::swap(scores[i], scores[bestIdx]);

            Move m = list[i];
            Undo u;
            if (!pos.makeMove(m, u)) continue;
            int sc = -quiesce(pos, -beta, -alpha, qPly - 1);
            pos.unmakeMove(m, u);
            if (stopFlag->load(std::memory_order_relaxed)) return 0;
            if (sc >= beta) return beta;
            if (sc > alpha) alpha = sc;
        }
        return alpha;
    }

    int negamax(Position& pos, int depth, int alpha, int beta, int ply, bool allowNull) {
        localNodes++;
        checkTime();
        if (stopFlag->load(std::memory_order_relaxed)) return 0;

        if (ply >= MAX_PLY - 1) return pos.evaluate();
        if (ply > 0 && (pos.halfMove >= 100 || (pos.fullMove >= 50 && pos.isRepetition()))) return 0;

        int ownKings = pos.kingCount(pos.turn);
        if (ownKings == 0) return -MATE_SCORE + ply;

        bool inChk = pos.inCheck(pos.turn);
        bool fatalChk = inChk && (ownKings == 1);
        if (fatalChk) depth++;

        if (depth <= 0) return quiesce(pos, alpha, beta, 4);

        bool isPv = (beta - alpha > 1);
        int origAlpha = alpha;
        uint32_t ttMove = 0;
        TTDecoded tte;
        if (TT.probe(pos.hash, tte)) {
            ttMove = tte.move;
            if (!isPv && ply > 0 && tte.depth >= depth) {
                int s = tte.score;
                if (s > MATE_SCORE - 200) s -= ply;
                else if (s < -MATE_SCORE + 200) s += ply;
                if (tte.flag == FLAG_EXACT) return s;
                if (tte.flag == FLAG_LOWER && s >= beta) return s;
                if (tte.flag == FLAG_UPPER && s <= alpha) return s;
            }
        }

        // Null-move pruning (skip in check or low depth)
        if (allowNull && !isPv && !inChk && depth >= 3 && ply > 0) {
            int savedEp = pos.epSquare;
            pos.hash ^= zEp[savedEp >= 0 ? (savedEp % BOARD_DIM) : BOARD_DIM];
            pos.epSquare = -1;
            pos.hash ^= zEp[BOARD_DIM];
            pos.turn ^= 1;
            pos.hash ^= zSide;

            int R = depth >= 6 ? 3 : 2;
            int sc = -negamax(pos, depth - 1 - R, -beta, -beta + 1, ply + 1, false);

            pos.turn ^= 1;
            pos.hash ^= zSide;
            pos.hash ^= zEp[BOARD_DIM];
            pos.epSquare = savedEp;
            pos.hash ^= zEp[savedEp >= 0 ? (savedEp % BOARD_DIM) : BOARD_DIM];

            if (stopFlag->load(std::memory_order_relaxed)) return 0;
            if (sc >= beta && sc < MATE_SCORE - 200) return beta;
        }

        Move list[MAX_MOVES];
        int n = pos.genPseudo(list, false);
        int scores[MAX_MOVES];
        for (int i = 0; i < n; ++i) scores[i] = scoreMove(pos, list[i], ttMove, ply);

        int legalCount = 0;
        int bestScore = -INF;
        uint32_t bestMove = 0;

        for (int i = 0; i < n; ++i) {
            int bestIdx = i;
            for (int j = i + 1; j < n; ++j) if (scores[j] > scores[bestIdx]) bestIdx = j;
            std::swap(list[i], list[bestIdx]);
            std::swap(scores[i], scores[bestIdx]);

            Move m = list[i];
            bool isQuiet = (pos.board[m.to()] == EMPTY && !m.isEp() && !m.promo());
            Undo u;
            if (!pos.makeMove(m, u)) continue;
            legalCount++;

            int sc;
            if (legalCount == 1) {
                sc = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
            } else {
                int red = 0;
                if (depth >= 3 && legalCount >= 6 && isQuiet && !inChk && !pos.inCheck(pos.turn)) {
                    red = 1 + (legalCount >= 18 ? 1 : 0) + (depth >= 6 ? 1 : 0);
                }
                sc = -negamax(pos, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
                if (sc > alpha && red > 0) {
                    sc = -negamax(pos, depth - 1, -alpha - 1, -alpha, ply + 1, true);
                }
                if (sc > alpha && sc < beta) {
                    sc = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
                }
            }

            pos.unmakeMove(m, u);
            if (stopFlag->load(std::memory_order_relaxed)) return 0;

            if (sc > bestScore) {
                bestScore = sc;
                bestMove = m.v;
            }
            if (sc > alpha) {
                alpha = sc;
                if (alpha >= beta) {
                    if (isQuiet && ply < MAX_PLY) {
                        if (killers[ply][0] != m.v) {
                            killers[ply][1] = killers[ply][0];
                            killers[ply][0] = m.v;
                        }
                        int& h = history[pos.turn][m.from()][m.to()];
                        h = std::min(5000000, h + depth * depth * 12);
                    }
                    break;
                }
            }
        }

        if (legalCount == 0) {
            return fatalChk ? -MATE_SCORE + ply : 0;
        }

        int storeScore = bestScore;
        if (storeScore > MATE_SCORE - 200) storeScore += ply;
        else if (storeScore < -MATE_SCORE + 200) storeScore -= ply;
        int flag = bestScore <= origAlpha ? FLAG_UPPER : bestScore >= beta ? FLAG_LOWER : FLAG_EXACT;
        TT.store(pos.hash, bestMove, storeScore, depth, flag);
        return bestScore;
    }

    std::vector<Move> extractPv(Position pos, Move firstMove, int maxLen) const {
        std::vector<Move> pv;
        std::vector<Undo> undos;
        pv.push_back(firstMove);
        Undo u0;
        if (!pos.makeMove(firstMove, u0)) return {};
        undos.push_back(u0);

        for (int i = 1; i < maxLen; ++i) {
            TTDecoded tte;
            if (!TT.probe(pos.hash, tte) || tte.move == 0) break;
            Move m(tte.move);
            Move list[MAX_MOVES];
            int n = pos.genPseudo(list, false);
            bool valid = false;
            for (int k = 0; k < n; ++k) {
                if (list[k] == m) { valid = true; break; }
            }
            if (!valid) break;
            Undo u;
            if (!pos.makeMove(m, u)) break;
            pv.push_back(m);
            undos.push_back(u);
        }
        return pv;
    }
};

Move parseUciMove(const Position& pos, const std::string& uci) {
    Move list[MAX_MOVES];
    int n = pos.genPseudo(list, false);
    for (int i = 0; i < n; ++i) {
        if (moveToUci(list[i]) == uci) return list[i];
    }
    return Move(0);
}

void runSearch(Position rootPos, int moveTimeMs, int maxDepth) {
    gStop.store(false, std::memory_order_relaxed);
    gNodes.store(0, std::memory_order_relaxed);

    auto start = std::chrono::steady_clock::now();
    auto deadline = start + std::chrono::milliseconds(std::max(100, moveTimeMs));
    int depthLimit = maxDepth > 0 ? std::min(maxDepth, 24) : 16;

    int numThreads = std::max(1, std::min(4, gThreads));
    std::vector<std::thread> helpers;
    std::vector<SearchWorker> helperWorkers(numThreads);

    // Launch Lazy SMP helper threads (offset depth slightly for tree diversity)
    for (int t = 1; t < numThreads; ++t) {
        helperWorkers[t].threadId = t;
        helperWorkers[t].deadline = deadline;
        helperWorkers[t].timeLimited = true;
        Position copy = rootPos;
        helpers.emplace_back([&, t, copy]() mutable {
            for (int d = 1 + (t % 2); d <= depthLimit; ++d) {
                if (gStop.load(std::memory_order_relaxed)) break;
                helperWorkers[t].negamax(copy, d, -INF, INF, 0, true);
            }
            gNodes.fetch_add(helperWorkers[t].localNodes, std::memory_order_relaxed);
        });
    }

    SearchWorker mainWorker;
    mainWorker.threadId = 0;
    mainWorker.deadline = deadline;
    mainWorker.timeLimited = (maxDepth <= 0 || moveTimeMs > 0);

    Move bestMove(0);
    int bestScore = 0;

    Move rootList[MAX_MOVES];
    int rootN = rootPos.genPseudo(rootList, false);
    std::vector<Move> legalRoot;
    for (int i = 0; i < rootN; ++i) {
        Undo u;
        if (rootPos.makeMove(rootList[i], u)) {
            legalRoot.push_back(rootList[i]);
            rootPos.unmakeMove(rootList[i], u);
        }
    }

    if (!legalRoot.empty()) {
        bestMove = legalRoot[0];
        for (int depth = 1; depth <= depthLimit; ++depth) {
            int alpha = -INF, beta = INF;
            if (depth >= 3 && std::abs(bestScore) < MATE_SCORE - 500) {
                alpha = bestScore - 45;
                beta = bestScore + 45;
            }

            Move iterBest = bestMove;
            int iterScore = -INF;
            bool aborted = false;

            while (true) {
                iterScore = -INF;
                int a = alpha;
                TTDecoded tte;
                uint32_t ttM = TT.probe(rootPos.hash, tte) ? tte.move : bestMove.v;
                std::sort(legalRoot.begin(), legalRoot.end(), [&](Move x, Move y) {
                    return mainWorker.scoreMove(rootPos, x, ttM, 0) > mainWorker.scoreMove(rootPos, y, ttM, 0);
                });

                for (size_t i = 0; i < legalRoot.size(); ++i) {
                    Move m = legalRoot[i];
                    Undo u;
                    rootPos.makeMove(m, u);
                    int sc;
                    if (i == 0) {
                        sc = -mainWorker.negamax(rootPos, depth - 1, -beta, -a, 1, true);
                    } else {
                        sc = -mainWorker.negamax(rootPos, depth - 1, -a - 1, -a, 1, true);
                        if (sc > a && sc < beta) {
                            sc = -mainWorker.negamax(rootPos, depth - 1, -beta, -a, 1, true);
                        }
                    }
                    rootPos.unmakeMove(m, u);
                    if (gStop.load(std::memory_order_relaxed)) { aborted = true; break; }
                    if (sc > iterScore) {
                        iterScore = sc;
                        iterBest = m;
                    }
                    if (sc > a) a = sc;
                    if (a >= beta) break;
                }

                if (aborted) break;
                if (iterScore <= alpha && alpha > -INF) {
                    alpha = std::max(-INF, alpha - 140);
                } else if (iterScore >= beta && beta < INF) {
                    beta = std::min(INF, beta + 140);
                } else {
                    break;
                }
            }

            if (aborted) break;
            bestMove = iterBest;
            bestScore = iterScore;
            TT.store(rootPos.hash, bestMove.v, bestScore, depth, FLAG_EXACT);

            uint64_t totalNodes = gNodes.load(std::memory_order_relaxed) + mainWorker.localNodes;
            auto now = std::chrono::steady_clock::now();
            long long ms = std::max<long long>(1LL, std::chrono::duration_cast<std::chrono::milliseconds>(now - start).count());
            uint64_t nps = (totalNodes * 1000ULL) / static_cast<uint64_t>(ms);

            auto pv = mainWorker.extractPv(rootPos, bestMove, 8);
            std::cout << "info depth " << depth;
            if (std::abs(bestScore) >= MATE_SCORE - 200) {
                int plyMate = MATE_SCORE - std::abs(bestScore);
                int mateIn = (bestScore > 0 ? 1 : -1) * std::max(1, (plyMate + 1) / 2);
                std::cout << " score mate " << mateIn;
            } else {
                std::cout << " score cp " << bestScore;
            }
            std::cout << " nodes " << totalNodes << " nps " << nps << " time " << ms << " pv";
            for (Move pm : pv) std::cout << " " << moveToUci(pm);
            std::cout << std::endl;

            if (std::abs(bestScore) >= MATE_SCORE - 100) break;
        }
    }

    gStop.store(true, std::memory_order_relaxed);
    for (auto& th : helpers) if (th.joinable()) th.join();

    std::cout << "bestmove " << moveToUci(bestMove) << std::endl;
}

} // namespace

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    initTables();
    TT.resizeMb(gHashMb);

    Position pos;
    pos.setFen(START_FEN);

    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.empty()) continue;
        std::istringstream iss(line);
        std::string cmd;
        iss >> cmd;

        if (cmd == "uci") {
            std::cout << "id name JumboEngine 1.2 (16x16 True Dual-King)\n";
            std::cout << "id author Gardner Studio\n";
            std::cout << "option name Hash type spin default 256 min 16 max 512\n";
            std::cout << "option name Threads type spin default 2 min 1 max 4\n";
            std::cout << "option name Contempt type spin default 0 min -100 max 100\n";
            std::cout << "uciok" << std::endl;
        } else if (cmd == "isready") {
            std::cout << "readyok" << std::endl;
        } else if (cmd == "ucinewgame") {
            TT.clear();
            pos.setFen(START_FEN);
        } else if (cmd == "setoption") {
            std::string tok, name, val;
            iss >> tok; // name
            while (iss >> tok && tok != "value") {
                if (!name.empty()) name += " ";
                name += tok;
            }
            iss >> val;
            if (name == "Hash") {
                gHashMb = std::max(16, std::min(512, std::atoi(val.c_str())));
                TT.resizeMb(gHashMb);
            } else if (name == "Threads") {
                gThreads = std::max(1, std::min(4, std::atoi(val.c_str())));
            } else if (name == "Contempt") {
                gContempt = std::max(-100, std::min(100, std::atoi(val.c_str())));
            } else if (name == "Clear Hash") {
                TT.clear();
            }
        } else if (cmd == "position") {
            std::string sub;
            iss >> sub;
            if (sub == "startpos") {
                pos.setFen(START_FEN);
                iss >> sub; // optional "moves"
            } else if (sub == "fen") {
                std::string fen, part;
                for (int i = 0; i < 6 && (iss >> part); ++i) {
                    if (part == "moves") { sub = "moves"; break; }
                    if (!fen.empty()) fen += " ";
                    fen += part;
                }
                pos.setFen(fen);
            }
            if (sub == "moves") {
                std::string mv;
                while (iss >> mv) {
                    Move m = parseUciMove(pos, mv);
                    if (m.v != 0) {
                        Undo u;
                        pos.makeMove(m, u);
                    }
                }
            }
        } else if (cmd == "go") {
            int movetime = 1500;
            int depth = 0;
            std::string tok;
            while (iss >> tok) {
                if (tok == "movetime") iss >> movetime;
                else if (tok == "depth") iss >> depth;
            }
            runSearch(pos, movetime, depth);
        } else if (cmd == "stop") {
            gStop.store(true, std::memory_order_relaxed);
        } else if (cmd == "quit") {
            break;
        }
    }
    return 0;
}

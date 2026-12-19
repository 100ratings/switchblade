/**
 * @file chess.js
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Theme data: chess (grid content definition).
 * @depends None.
 * @sideEffects None.
 */
export const chessTheme = {
        cols: 4,
        rows: 6,
        gridCols: 4,
        gridRows: 6,
        items: [
          { appState: "\u2654", n: "White King", c: "w" },
          { appState: "\u2655", n: "White Queen", c: "w" },
          { appState: "\u2656", n: "White Rook", c: "w" },
          { appState: "\u2657", n: "White Bishop", c: "w" },
          { appState: "\u2658", n: "White Knight", c: "w" },
          { appState: "\u2659", n: "White Pawn", c: "w" },
          { appState: "\u265A", n: "Black King", c: "b" },
          { appState: "\u265B", n: "Black Queen", c: "b" },
          { appState: "\u265C", n: "Black Rook", c: "b" },
          { appState: "\u265D", n: "Black Bishop", c: "b" },
          { appState: "\u265E", n: "Black Knight", c: "b" },
          { appState: "\u265F", n: "Black Pawn", c: "b" },
        ],
        peekQuintaSource: "item_caption",
      };

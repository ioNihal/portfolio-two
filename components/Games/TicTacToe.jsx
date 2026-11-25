"use client";

import { useEffect, useState } from "react";
import GameButton from "./GameButton";
import GameFrame from "./GameFrame";

const wins = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const getWinner = (board) => wins.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]) ? board[wins.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c])[0]] : null;
const available = (board) => board.flatMap((value, index) => (value ? [] : [index]));

function minimax(board, maximizing) {
  const winner = getWinner(board);
  if (winner === "O") return 10;
  if (winner === "X") return -10;
  const choices = available(board);
  if (!choices.length) return 0;
  const scores = choices.map((index) => {
    const next = [...board];
    next[index] = maximizing ? "O" : "X";
    return minimax(next, !maximizing);
  });
  return maximizing ? Math.max(...scores) : Math.min(...scores);
}

function computerMove(board) {
  return available(board).reduce((best, index) => {
    const next = [...board];
    next[index] = "O";
    const score = minimax(next, false);
    return score > best.score ? { index, score } : best;
  }, { index: -1, score: -Infinity }).index;
}

export default function TicTacToe() {
  const [board, setBoard] = useState(Array(9).fill(""));
  const [turn, setTurn] = useState("X");
  const winner = getWinner(board);
  const draw = !winner && !available(board).length;

  useEffect(() => {
    if (turn !== "O" || winner || draw) return undefined;
    const timer = window.setTimeout(() => {
      setBoard((current) => {
        const index = computerMove(current);
        return index < 0 ? current : current.map((value, cell) => cell === index ? "O" : value);
      });
      setTurn("X");
    }, 280);
    return () => window.clearTimeout(timer);
  }, [turn, winner, draw]);

  const choose = (index) => {
    if (turn !== "X" || board[index] || winner || draw) return;
    setBoard((current) => current.map((value, cell) => cell === index ? "X" : value));
    setTurn("O");
  };
  const restart = () => { setBoard(Array(9).fill("")); setTurn("X"); };
  const status = winner ? `${winner === "X" ? "You win" : "Computer wins"}.` : draw ? "Draw." : turn === "X" ? "Your move — X." : "Computer is thinking…";

  return (
    <GameFrame title="Tic-tac-toe" description="You are X. The computer is patient." instructions="Choose an empty square. The opponent uses a small minimax search, so it will not lose." bgm="tic-tac-toe">
      <div className="mx-auto max-w-sm">
        <div className="mb-5 flex items-end justify-between font-mono text-xs text-muted"><span role="status">{status}</span><GameButton onClick={restart}>new game ↻</GameButton></div>
        <div role="group" aria-label="Tic-tac-toe board" className="grid aspect-square grid-cols-3 gap-px bg-border-main">
          {board.map((value, index) => <button key={index} type="button" onClick={() => choose(index)} aria-label={value ? `Square ${index + 1}: ${value}` : `Choose square ${index + 1}`} disabled={turn !== "X" || Boolean(value) || Boolean(winner) || draw} className="flex cursor-pointer items-center justify-center bg-background font-serif text-5xl text-foreground transition-colors hover:bg-card focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:hover:bg-background sm:text-6xl">{value}</button>)}
        </div>
      </div>
    </GameFrame>
  );
}

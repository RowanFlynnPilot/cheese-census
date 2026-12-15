import { useEffect, useMemo, useRef, useState } from "react";
import type { Award, Cheese, Creamery } from "../types";
import { QUIZ, quizMatches } from "../quiz";
import { saveBoardImage } from "../boardImage";
import { currentShareUrl, hasShareSheet, shareLink } from "../share";
import BoardArt from "./BoardArt";
import Wedge from "./Wedge";

/** The match quiz: five questions, three cheeses. The answers live in the URL
 *  (App mirrors them), so a result can be sent as a link; quiz.ts does the
 *  matching. Nothing is stored and nothing leaves the browser. */

interface Props {
  cheeses: Cheese[];
  creameriesById: Map<string, Creamery>;
  awardsByCheese: Map<string, Award[]>;
  answers: number[];
  onAnswers: (answers: number[]) => void;
  onOpen: (id: string) => void;
  onStartBoard: (ids: string[]) => void;
  onBrowse: () => void;
}

const TITLE = "My three Wisconsin cheeses";

export default function QuizView({
  cheeses,
  creameriesById,
  awardsByCheese,
  answers,
  onAnswers,
  onOpen,
  onStartBoard,
  onBrowse,
}: Props) {
  const done = answers.length === QUIZ.length;
  const step = Math.min(answers.length, QUIZ.length - 1);
  const question = QUIZ[step];
  const matches = useMemo(
    () => quizMatches(answers, cheeses, (id) => awardsByCheese.get(id)?.length ?? 0),
    [answers, cheeses, awardsByCheese],
  );

  // Each new question, and the result, takes focus on its heading so a
  // keyboard or screen reader lands on what changed.
  const head = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) head.current?.focus({ preventScroll: true });
  }, [answers.length]);
  const go = (next: number[]) => {
    moved.current = true;
    onAnswers(next);
  };

  const art = useRef<SVGSVGElement>(null);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [pictured, setPictured] = useState<"idle" | "working" | "saved" | "failed">("idle");
  async function share() {
    const result = await shareLink(currentShareUrl(), `${TITLE} — The Cheese Census`);
    if (result === "shared" || result === "dismissed") return;
    setCopied(result === "copied" ? "done" : "failed");
    window.setTimeout(() => setCopied("idle"), result === "copied" ? 1600 : 4000);
  }
  async function picture() {
    if (!art.current || pictured === "working") return;
    setPictured("working");
    const result = await saveBoardImage(
      art.current,
      matches.map((m) => ({
        name: m.cheese.name,
        maker: creameriesById.get(m.cheese.creamery_id)?.name ?? "",
      })),
      currentShareUrl(),
      TITLE,
    );
    setPictured(result === "failed" ? "failed" : result === "saved" ? "saved" : "idle");
    if (result === "saved" || result === "failed")
      window.setTimeout(() => setPictured("idle"), result === "failed" ? 4000 : 2400);
  }

  return (
    <div className="numbers-scroll">
      <div className="quiz">
        <span className="kicker">The match quiz</span>
        {!done ? (
          <>
            <p className="quiz-step">
              Question {step + 1} of {QUIZ.length}
            </p>
            <h2 className="quiz-ask" ref={head} tabIndex={-1}>
              {question.ask}
            </h2>
            <div className="quiz-answers">
              {question.answers.map((answer, i) => (
                <button
                  type="button"
                  className="quiz-answer"
                  key={answer.label}
                  onClick={() => go([...answers.slice(0, step), i])}
                >
                  {answer.label}
                </button>
              ))}
            </div>
            <p className="quiz-nav">
              {step > 0 && (
                <button type="button" className="linkish" onClick={() => go(answers.slice(0, step - 1))}>
                  ← Back a question
                </button>
              )}
            </p>
            {step === 0 && (
              <p className="quiz-note">
                Five questions, three cheeses from the census. Your answers are matched to each
                cheese&rsquo;s recorded texture, flavor notes and add-ins. Nothing is saved.
              </p>
            )}
          </>
        ) : (
          <>
            <h2 className="quiz-ask" ref={head} tabIndex={-1}>
              {matches.length === 0
                ? "No cheese in the census fits all of that."
                : matches.length === 1
                  ? "One cheese for you"
                  : `${matches.length === 2 ? "Two" : "Three"} cheeses for you`}
            </h2>
            <p className="quiz-you">
              You said: {QUIZ.map((q, i) => q.answers[answers[i]].label.toLowerCase()).join(" · ")}.
            </p>
            {matches.length > 0 && (
              <>
                <BoardArt picks={matches.map((m) => m.cheese)} size={3} svgRef={art} />
                <ol className="quiz-results">
                  {matches.map(({ cheese, because }) => {
                    const maker = creameriesById.get(cheese.creamery_id);
                    const wins = awardsByCheese.get(cheese.id)?.length ?? 0;
                    return (
                      <li key={cheese.id}>
                        <button type="button" className="quiz-result" onClick={() => onOpen(cheese.id)}>
                          <Wedge cheese={cheese} className="quiz-wedge" />
                          <span className="quiz-text">
                            <span className="quiz-name">{cheese.name}</span>
                            {maker && (
                              <span className="quiz-maker">
                                {maker.name} · {maker.city}
                                {wins > 0 ? ` · ${wins} award${wins === 1 ? "" : "s"}` : ""}
                              </span>
                            )}
                            <span className="quiz-why">Matched on: {because.join(", ")}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {matches.length < 3 && (
                  <p className="quiz-note">
                    Only {matches.length === 1 ? "one cheese fits" : "two cheeses fit"} at least half
                    of what you asked for.
                  </p>
                )}
                <div className="board-share">
                  <button
                    type="button"
                    className="board-action primary"
                    onClick={() => onStartBoard(matches.map((m) => m.cheese.id))}
                  >
                    Start a board with these
                  </button>
                  <button type="button" className="board-action" onClick={share}>
                    {copied === "done"
                      ? "Copied ✓"
                      : copied === "failed"
                        ? "Couldn't copy the link"
                        : hasShareSheet()
                          ? "Share my three"
                          : "Copy the link to my three"}
                  </button>
                  <button type="button" className="board-action" onClick={picture}>
                    {pictured === "working"
                      ? "Drawing…"
                      : pictured === "saved"
                        ? "Saved ✓"
                        : pictured === "failed"
                          ? "Couldn't make the picture"
                          : hasShareSheet()
                            ? "Share as a picture"
                            : "Save as a picture"}
                  </button>
                </div>
              </>
            )}
            <p className="quiz-nav">
              <button type="button" className="linkish" onClick={() => go([])}>
                Start over
              </button>
              {" · "}
              <button type="button" className="linkish" onClick={() => go(answers.slice(0, -1))}>
                Change my last answer
              </button>
              {" · "}
              <button type="button" className="linkish" onClick={onBrowse}>
                Browse the whole catalog
              </button>
            </p>
            <p className="quiz-note">
              A match is a starting point, not a verdict: it compares your answers with what the
              census records about each cheese, and breaks ties toward contest winners.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

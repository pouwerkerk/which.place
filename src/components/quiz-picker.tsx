import { BookOpen, Timer } from "lucide-react";
import type { ReactNode } from "react";
import ScrollFade from "./scroll-fade";

export default function QuizPicker({
  heading,
  practice,
  setPractice,
  children,
}: {
  heading: string;
  practice: boolean;
  setPractice: (practice: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="panel">
      <h2>{heading}</h2>
      <ScrollFade className="maps">{children}</ScrollFade>
      <div
        className="segments"
        data-practice={practice}
        role="group"
        aria-label="Round timing"
      >
        <button aria-pressed={!practice} onClick={() => setPractice(false)}>
          <Timer size={16} />
          Timed
        </button>
        <button aria-pressed={practice} onClick={() => setPractice(true)}>
          <BookOpen size={16} />
          Practice
        </button>
      </div>
      <p>
        Choose a quiz to{" "}
        {practice ? "play without a clock." : "start a timed round."}
      </p>
    </div>
  );
}

import { useRef } from "react";
import ScrollFade from "./scroll-fade";
import { ArrowUpRight, X } from "lucide-react";
import { describe, type Route } from "../navigation/site";
import { analyticsAvailable } from "../analytics/analytics";
import AnalyticsSetting from "../analytics/analytics-setting";
import QuizLinks from "./quiz-links";

export default function SiteFooter({
  route,
  follow,
}: {
  route: Route;
  follow: (route: Route) => void;
}) {
  const privacy = useRef<HTMLDialogElement>(null);
  const about = useRef<HTMLDialogElement>(null);
  const page = describe(route);
  return (
    <>
      <footer className="site-footer">
        <span>
          <span className="footer-prefix">Made by </span>
          <a href="https://pieter.is" target="_blank" rel="noopener noreferrer">
            Pieter Ouwerkerk
          </a>
        </span>
        <button
          className="privacy-link"
          aria-haspopup="dialog"
          onClick={() => about.current?.showModal()}
        >
          About
        </button>
        <button
          className="privacy-link"
          aria-haspopup="dialog"
          onClick={() => privacy.current?.showModal()}
        >
          Privacy
        </button>
        <a
          className="repo-link"
          href="https://github.com/pouwerkerk/which.place"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View on GitHub"
        >
          <span>
            <span className="footer-prefix">View on </span>GitHub
          </span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
      {/* What this page is and where else to go. It stays in the document
          while the game fills the screen. */}
      <dialog
        ref={about}
        className="about"
        aria-labelledby="about-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="panel">
          <div className="panel-heading">
            <h2 id="about-title">{page.heading}</h2>
            <button
              className="round-button"
              aria-label="Close about"
              onClick={() => about.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <p>{page.description}</p>
          <ScrollFade>
            <QuizLinks
              current={route}
              follow={(next) => {
                about.current?.close();
                follow(next);
              }}
            />
          </ScrollFade>
        </div>
      </dialog>
      <dialog
        ref={privacy}
        aria-labelledby="privacy-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="panel">
          <div className="panel-heading">
            <h2 id="privacy-title">Privacy</h2>
            <button
              className="round-button"
              aria-label="Close privacy"
              onClick={() => privacy.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <p>
            Your settings and run history are saved in this browser. Turning
            off analytics stops future reports and keeps your scores intact.
          </p>
          <p>
            The home page opens the map you played last or, on a first visit,
            the one for your time zone. Your browser makes that choice and
            sends the time zone nowhere.
          </p>
          {analyticsAvailable ? (
            <>
              <p>
                We send PostHog page views, game modes and quiz regions to see
                what people play. Load times help us spot delays. Scores,
                round times and retries help us tune the difficulty.
              </p>
              <AnalyticsSetting />
            </>
          ) : (
            <p>Analytics is off here. No game data is sent to PostHog.</p>
          )}
        </div>
      </dialog>
    </>
  );
}

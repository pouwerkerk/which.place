import { useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { analyticsAvailable } from "../utils/analytics";
import AnalyticsSetting from "./analytics-setting";

export default function SiteFooter() {
  const privacy = useRef<HTMLDialogElement>(null);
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

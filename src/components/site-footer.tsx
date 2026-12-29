import { useRef } from "react";
import ScrollFade from "./scroll-fade";
import { ChevronDown, X } from "lucide-react";
import { describe, siteName, type Route } from "../navigation/site";
import { analyticsAvailable } from "../analytics/analytics";
import AnalyticsSetting from "../analytics/analytics-setting";
import Credits from "./credits";
import QuizLinks from "./quiz-links";

const creator = (
  <a href="https://pieter.is" target="_blank" rel="noopener noreferrer">
    Pieter Ouwerkerk
  </a>
);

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
  const retention =
    "Reports expire after one month. PostHog deletes them in monthly batches.";
  const hostingNotice = location.hostname === "which.place" && (
    <p>
      GitHub Pages logs your IP address for security even when reports are off.
    </p>
  );
  const localData = (
    <p>
      <strong>On this device</strong> Your browser saves your settings
      and run history. It opens your last map or uses your time zone to
      pick the first one. Your time zone stays on this device.
    </p>
  );
  return (
    <>
      <footer className="site-footer">
        <span className="footer-credit">
          <span className="made-by">Made by {creator}</span>
          <span className="copyright">
            © {new Date().getFullYear()} {siteName}
          </span>
        </span>
        <button
          className="footer-link"
          aria-haspopup="dialog"
          onClick={() => about.current?.showModal()}
        >
          About
        </button>
        <button
          className="footer-link"
          aria-haspopup="dialog"
          onClick={() => privacy.current?.showModal()}
        >
          Privacy
        </button>
        <a
          className="footer-link"
          href="https://github.com/pouwerkerk/which.place"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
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
          <ScrollFade>
            <p className="quiz-description">{page.description}</p>
            <p className="byline">Created by {creator}</p>
            <QuizLinks
              current={route}
              follow={(next) => {
                about.current?.close();
                follow(next);
              }}
            />
            <Credits />
          </ScrollFade>
        </div>
      </dialog>
      <dialog
        ref={privacy}
        className="privacy"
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
          {analyticsAvailable ? (
            <>
              <p>
                Reports start with your first page view unless you or your
                browser opt out. Opting out won’t affect your scores.
              </p>
              <AnalyticsSetting />
              <div className="privacy-summary">
                <p>
                  PostHog processes reports in the US and assigns a new ID
                  each day.
                </p>
                <p>
                  {retention} Backups can last longer.
                </p>
                {hostingNotice}
              </div>
              <details>
                <summary className="button">
                  What we collect and keep
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <p>
                  <strong>What we collect</strong> Page views, quiz regions and
                  game modes tell us what people play. Load times help us spot
                  delays. Round starts, scores, times and retries help us adjust
                  difficulty.
                </p>
                <p>
                  <strong>How long we keep it</strong> PostHog processes reports
                  in the US and links them with an ID that changes daily.
                </p>
                <p>
                  {retention} Some reports can stay for about two more months.
                  Backup copies can last about two weeks after deletion.
                </p>
                {hostingNotice}
                {localData}
              </details>
            </>
          ) : (
            <>
              <p>Analytics is off here. No game data is sent to PostHog.</p>
              {hostingNotice}
              {localData}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

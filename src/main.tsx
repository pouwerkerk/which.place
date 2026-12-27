import React from "react";
import ReactDOM from "react-dom/client";
import { ArrowUpRight } from "lucide-react";
import App from "./App";
import "./index.css";

function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>
        Made by{" "}
        <a href="https://pieter.is" target="_blank" rel="noopener noreferrer">
          Pieter Ouwerkerk
        </a>
      </span>
      <a
        className="repo-link"
        href="https://github.com/pouwerkerk/which.place"
        target="_blank"
        rel="noopener noreferrer"
      >
        View on GitHub
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </footer>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
    <SiteFooter />
  </React.StrictMode>,
);

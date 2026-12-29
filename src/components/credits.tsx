import { ChevronDown, Download } from "lucide-react";
import { countryData } from "../loaders/world-countries";
import { routing } from "../navigation/site";

// The single-file game has no adjacent files. Only prepare a download when
// requested, so starting a round never copies the embedded notices.
function saveEmbedded(file: string, templateId?: string) {
  const contents = templateId
    ? document.querySelector<HTMLTemplateElement>(`template#${templateId}`)!
        .content.textContent!
    : JSON.stringify(countryData);
  const type = templateId ? "text/plain" : "application/json";
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const files = [
  { name: "Country data (JSON)", file: "countries.json" },
  {
    name: "MIT license",
    file: "LICENSE.txt",
    templateId: "which-place-license",
  },
  {
    name: "Third-party notices",
    file: "third-party-notices.txt",
    templateId: "third-party-notices",
  },
];

export default function Credits() {
  return (
    <details
      className="credits"
      onToggle={({ currentTarget }) => {
        // The summary sits at the bottom of the scrollable About panel.
        if (currentTarget.open)
          currentTarget.scrollIntoView({ block: "start" });
      }}
    >
      <summary className="button">
        Credits
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <p>
        Country data adapted from{" "}
        <a
          href="https://github.com/mledoze/countries"
          target="_blank"
          rel="noreferrer"
        >
          world-countries
        </a>{" "}
        under the{" "}
        <a
          href="https://opendatacommons.org/licenses/odbl/1-0/"
          target="_blank"
          rel="noreferrer"
        >
          Open Database License 1.0
        </a>
        .
      </p>
      <p>
        Maps and imagery from US Atlas, World Atlas, Natural Earth and NASA.
        We drew Oman’s flag for Which Place. Other flags come from Hata and
        Wikimedia Commons.
      </p>
      <div className="credit-files">
        {files.map(({ name, file, templateId }) => {
          const label = (
            <>
              <Download size={15} aria-hidden="true" />
              {name}
            </>
          );
          return routing.hash ? (
            <button key={file} onClick={() => saveEmbedded(file, templateId)}>
              {label}
            </button>
          ) : (
            <a key={file} href={`/${file}`} download={file}>
              {label}
            </a>
          );
        })}
      </div>
    </details>
  );
}

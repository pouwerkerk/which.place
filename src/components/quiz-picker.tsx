import { BookOpen, Timer, Check } from "lucide-react";
import { Fragment } from "react";
import {
  countries,
  followInPage,
  href,
  mapRoutes,
  slug,
  type Route,
} from "../navigation/site";
import ScrollFade from "./scroll-fade";

// Use the same geographic order for every game, independent of legacy URLs.
const regions = mapRoutes.flatMap(({ mode }) => {
  if (mode.slug === "world")
    return [
      {
        slug: mode.slug,
        name: "World",
        count: `${countries()} countries`,
        nested: false,
      },
    ];
  if (!mode.continent) return [];
  const rows = [
    {
      slug: mode.slug,
      name: mode.continent,
      count: `${countries(mode.continent)} countries`,
      nested: false,
    },
  ];
  if (mode.slug === "north-america")
    rows.push(
      { slug: "canada", name: "Canada", count: "10 provinces", nested: true },
      {
        slug: "us-states",
        name: "United States",
        count: "50 states",
        nested: true,
      },
    );
  return rows;
});

export default function QuizPicker<T extends Route>({
  heading,
  practice,
  setPractice,
  routes,
  current,
  choose,
}: {
  heading: string;
  practice: boolean;
  setPractice: (practice: boolean) => void;
  routes: T[];
  current: string;
  choose: (route: T) => void;
}) {
  return (
    <div className="panel">
      <h2>{heading}</h2>
      <ScrollFade className="maps">
        {regions.map((region, i) => {
          const route = routes.find((r) => slug(r) === region.slug);
          if (!route) return null;
          const selected = region.slug === current;
          const detail =
            route.game === "maps" && route.mode.listOnly
              ? "List · " + region.count
              : region.count;
          return (
            <Fragment key={region.slug}>
              {i === 1 && <h3>Continents</h3>}
              <a
                className="button"
                data-nested={region.nested || undefined}
                href={href(route, practice)}
                aria-description={detail}
                aria-current={selected ? "page" : undefined}
                onClick={(event) => followInPage(event, () => choose(route))}
              >
                {region.name}
                <small aria-hidden="true">
                  {selected && <Check size={16} />}
                  {detail}
                </small>
              </a>
            </Fragment>
          );
        })}
      </ScrollFade>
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

import {
  capitalRoutes,
  flagRoutes,
  followInPage,
  href,
  linkName,
  mapRoutes,
} from "../navigation/site";
import type { Route } from "../navigation/site";

const lists = [
  { name: "Map quizzes", routes: mapRoutes },
  { name: "Flag quizzes", routes: flagRoutes },
  { name: "Capital quizzes", routes: capitalRoutes },
];

// Every quiz, as links. A page shows them before its game starts and the
// game keeps them in its About panel.
export default function QuizLinks({
  current,
  follow,
}: {
  current?: Route;
  follow?: (route: Route) => void;
}) {
  return (
    <nav className="quiz-links" aria-label="All quizzes">
      {lists.map((list) => (
        <section key={list.name}>
          <h2>{list.name}</h2>
          <ul>
            {list.routes.map((route) => (
              <li key={href(route)}>
                <a
                  href={href(route)}
                  aria-current={
                    current && href(current) === href(route)
                      ? "page"
                      : undefined
                  }
                  onClick={
                    follow &&
                    ((event) => followInPage(event, () => follow(route)))
                  }
                >
                  {linkName(route)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}

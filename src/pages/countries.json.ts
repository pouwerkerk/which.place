import { countryData } from "../loaders/world-countries";

// Offer the same transformed world-countries dataset the quizzes use.
export const GET = () => Response.json(countryData);

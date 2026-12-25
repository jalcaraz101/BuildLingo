import { Link } from "react-router-dom";
import { useLearner } from "../state/learner";

export function ContinueLearning() {
  const { resume } = useLearner().state;
  if (!resume) return null;
  const to = resume.view === "missed"
    ? `/missed?language=${resume.language}`
    : `/start?lesson=${resume.lesson}&language=${resume.language}&resume=1`;
  return <Link className="button" to={to}>Continue learning</Link>;
}

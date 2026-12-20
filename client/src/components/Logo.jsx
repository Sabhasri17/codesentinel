import { Link } from "react-router-dom";

export default function Logo({ to = "/" }) {
  return (
    <Link to={to} className="logo" aria-label="CodeSentinel home">
      <span className="logo-mark" aria-hidden="true">
        CS
      </span>
      <span className="logo-text">CodeSentinel</span>
    </Link>
  );
}
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="full-page-center">
      <h1>404</h1>
      <p className="muted">This page does not exist.</p>
      <Link to="/" className="btn btn-primary">
        Back to home
      </Link>
    </div>
  );
}
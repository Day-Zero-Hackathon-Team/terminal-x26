import { Link } from "react-router-dom";
import { PageHeader } from "../components/Layout";

export function NotFound() {
  return (
    <div>
      <PageHeader title="Page not found" />
      <Link to="/home" className="btn-primary">Go to Home</Link>
    </div>
  );
}

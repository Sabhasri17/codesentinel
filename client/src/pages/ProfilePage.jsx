import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, logout } = useAuth();

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";

  return (
    <>
      <h1 className="page-title">Profile</h1>
      <p className="page-sub">Your account details.</p>

      <section className="card profile-card">
        <dl className="profile-list">
          <dt>Name</dt>
          <dd>{user?.name}</dd>

          <dt>Email</dt>
          <dd>{user?.email}</dd>

          <dt>Role</dt>
          <dd>
            <span className="badge">{user?.role}</span>
          </dd>

          <dt>Member since</dt>
          <dd>{memberSince}</dd>
        </dl>

        <button type="button" className="btn btn-ghost" onClick={logout}>
          Log out
        </button>
      </section>
    </>
  );
}
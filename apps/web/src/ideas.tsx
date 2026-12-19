import { useEffect, useState } from "react";
import { api } from "./api";
type Idea = {
  id: string;
  title: string;
  detail: string;
  kind: string;
  status: string;
  user?: { username: string };
};
export function Ideas({
  admin = false,
  signedIn = true,
  onSignIn,
}: {
  admin?: boolean;
  signedIn?: boolean;
  onSignIn?: () => void;
}) {
  const [rows, setRows] = useState<Idea[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [version, setVersion] = useState(0);
  const path = admin ? "/admin/ideas" : "/ideas";
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    api<Idea[]>(path)
      .then((r) => {
        if (active) setRows(r);
      })
      .catch((e) => {
        if (active) setMessage(e.message);
      });
    return () => {
      active = false;
    };
  }, [signedIn, path, version]);
  async function send(body: unknown, id = "", form?: HTMLFormElement) {
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{ delta?: number }>(path + id, "POST", body);
      form?.reset();
      setMessage(
        !id
          ? "Submitted for review."
          : result.delta
            ? result.delta + " credits awarded."
            : "Idea declined.",
      );
      setVersion((n) => n + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>{admin ? "Review ideas" : "More ways to earn credits"}</h2>
      {!admin && (
        <>
          <p>
            Earn <strong>100 credits</strong> for a selected project idea or{" "}
            <strong>50 credits</strong> for a selected feature. Only original
            ideas approved by the team earn credits. You can have three ideas in
            review.
          </p>
          {signedIn ? (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Submit your idea
              </summary>
              <form
                className="account-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  void send(Object.fromEntries(new FormData(form)), "", form);
                }}
              >
                <label>
                  Idea type
                  <select name="kind">
                    <option value="PROJECT">New project · 100 credits</option>
                    <option value="FEATURE">Feature add-on · 50 credits</option>
                  </select>
                </label>
                <label>
                  Title
                  <input required name="title" minLength={5} maxLength={100} />
                </label>
                <label>
                  Who would use it and what would they build or learn?
                  <textarea
                    name="detail"
                    rows={5}
                    required
                    minLength={40}
                    maxLength={1500}
                    placeholder="Describe the problem, your solution and a concrete example (40–1500 characters)."
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Submit for review
                </button>
              </form>
            </details>
          ) : (
            <button onClick={onSignIn}>Sign in to submit</button>
          )}
        </>
      )}
      <p role="status">{message}</p>
      {admin && rows.length === 0 && !message && (
        <p>No ideas waiting for review.</p>
      )}
      {rows.map((r) => {
        const points = r.kind === "PROJECT" ? 100 : 50;
        return (
          <article
            key={r.id}
            style={{
              overflowWrap: "anywhere",
              borderTop: "1px solid #dce2ea",
              paddingBlock: 12,
            }}
          >
            <small>
              {r.user && "@" + r.user.username + " · "}
              {r.kind} · {r.status}
              {r.status === "APPROVED" ? " · +" + points + " credits" : ""}
            </small>
            <h3>{r.title}</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{r.detail}</p>
            {admin && (
              <div className="admin-actions">
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => {
                    if (
                      confirm(
                        "Award " + points + " credits for “" + r.title + "”?",
                      )
                    )
                      void send({ status: "APPROVED" }, "/" + r.id);
                  }}
                >
                  Approve · {points} credits
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Decline this idea without awarding credits?"))
                      void send({ status: "REJECTED" }, "/" + r.id);
                  }}
                >
                  Decline
                </button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

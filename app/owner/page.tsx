"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import "./owner.css";
import Onboarding from "@/components/onboarding";
type Institute = {
  id: string;
  name: string;
  active: boolean;
  storage_limit_bytes: number;
  student_limit: number;
  upload_limit_bytes: number;
  subscription_expires_at: string | null;
};
type Dashboard = {
  email_test_mode?: boolean;
  institutes: Institute[];
  admins: {
    id: string;
    name: string;
    email: string;
    institute_id: string;
    status: string;
  }[];
  invitations: {
    id: string;
    email: string;
    admin_name: string;
    institute_id: string;
    claimed_by: string | null;
  }[];
  payments: {
    id: string;
    institute_id: string;
    amount_minor: number;
    currency: string;
    paid_at: string;
    reference: string;
  }[];
  events: { id: string; action: string; created_at: string }[];
};
const defaults = {
  name: "",
  active: false,
  storage_limit_bytes: 300000000,
  student_limit: 100,
  upload_limit_bytes: 20000000,
  subscription_expires_at: null,
};
export default function OwnerPage() {
  const [data, setData] = useState<Dashboard | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState<Partial<Institute> | null>(null);
  async function load() {
    setData(await api("owner/dashboard"));
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  async function save(path: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api(`owner/${path}`, method, body);
      await load();
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function institute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const expiry = String(form.get("expiry") ?? "");
    const body = {
      ...(edit?.id ? { id: edit.id } : {}),
      name: form.get("name"),
      active: form.get("active") === "on",
      storage_limit_bytes: Math.round(Number(form.get("storage")) * 1000000),
      student_limit: Number(form.get("accounts")),
      upload_limit_bytes: Math.round(Number(form.get("upload")) * 1000000),
      subscription_expires_at: expiry
        ? new Date(`${expiry}T23:59:59.999Z`).toISOString()
        : null,
    };
    if (await save("institutes", edit?.id ? "PATCH" : "POST", body)) {
      setEdit(null);
      setNotice("Institute saved.");
    }
  }
  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await save("admins", "POST", {
      institute_id: form.get("institute"),
      name: form.get("name"),
      email: form.get("email"),
    });
    if (result)
      setNotice(
        `Invitation created for ${result.email}. Share Platform ID ${result.platform_id} and ${result.signup_url}. The admin chooses their password and verifies their email. No email was sent automatically.`,
      );
  }
  async function payment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await save("payments", "POST", {
      institute_id: form.get("institute"),
      amount_minor: Math.round(Number(form.get("amount")) * 100),
      currency: form.get("currency"),
      paid_at: new Date(`${form.get("date")}T12:00:00Z`).toISOString(),
      reference: form.get("reference"),
    });
    if (result)
      setNotice(
        "Payment recorded. Set the institute's active status and expiry separately.",
      );
  }
  const name = (id: string) =>
    data?.institutes.find((i) => i.id === id)?.name ?? "Institute";
  const select = () => (
    <label>
      Institute
      <select name="institute" required defaultValue="">
        <option value="" disabled>
          Select institute
        </option>
        {data?.institutes.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <main className="owner-shell">
      <header>
        <div>
          <p className="eyebrow">Student Platform</p>
          <h1>Super Admin</h1>
          <p>Institutes, administrators, and subscriptions.</p>
        </div>
        <button
          onClick={async () => {
            await api("auth/logout", "POST");
            window.location.assign("/login");
          }}
        >
          Sign out
        </button>
      </header>
      {error && (
        <p className="notice" role="alert">
          {error}
          {!data && (
            <>
              {" "}
              <a href="/login">Sign in</a>
            </>
          )}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!data && !error && <p>Loading owner workspace…</p>}
      {data && (
        <>
          {data.email_test_mode && (
            <p className="notice" role="status">
              Email delivery is in test mode. Institute admins cannot finish OTP
              verification until a sending domain is verified. Invitations can
              be prepared now.
            </p>
          )}
          <Onboarding onCreated={load} />
          <section className="panel">
            <div className="section-heading">
              <h2>Institutes</h2>
              <button
                className="primary"
                disabled={busy}
                onClick={() => setEdit(defaults)}
              >
                Add institute
              </button>
            </div>
            <div className="owner-grid">
              {data.institutes.map((i) => (
                <article className="panel" key={i.id}>
                  <h3>{i.name}</h3>
                  <p>
                    {!i.active
                      ? "Suspended"
                      : i.subscription_expires_at &&
                          Date.parse(i.subscription_expires_at) <= Date.now()
                        ? "Expired"
                        : "Active"}
                  </p>
                  <p>
                    {i.storage_limit_bytes / 1000000} MB storage ·{" "}
                    {i.student_limit} assigned accounts
                  </p>
                  <p>
                    Expiry:{" "}
                    {i.subscription_expires_at
                      ? new Date(i.subscription_expires_at).toLocaleDateString()
                      : "No expiry set"}
                  </p>
                  <p>
                    Admin onboarding:{" "}
                    {data.admins.some(
                      (a) => a.institute_id === i.id && a.status === "active",
                    )
                      ? "Email verified · active admin"
                      : data.invitations.some((a) => a.institute_id === i.id)
                        ? "Invitation created · awaiting registration and OTP"
                        : "Admin invitation needed"}
                  </p>
                  <button disabled={busy} onClick={() => setEdit(i)}>
                    Manage {i.name}
                  </button>
                </article>
              ))}
            </div>
          </section>
          {edit && (
            <section className="panel">
              <h2>{edit.id ? "Edit institute" : "New institute"}</h2>
              <form onSubmit={institute} key={edit.id ?? "new"}>
                <label>
                  Institute name
                  <input
                    name="name"
                    defaultValue={edit.name}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  Storage allowance (MB)
                  <input
                    name="storage"
                    type="number"
                    defaultValue={
                      (edit.storage_limit_bytes ?? 300000000) / 1000000
                    }
                    min={1}
                    max={1000000}
                    required
                  />
                </label>
                <label>
                  Assigned-account limit
                  <input
                    name="accounts"
                    type="number"
                    defaultValue={edit.student_limit}
                    min={1}
                    max={100000}
                    required
                  />
                </label>
                <label>
                  Maximum upload (MB)
                  <input
                    name="upload"
                    type="number"
                    defaultValue={
                      (edit.upload_limit_bytes ?? 20000000) / 1000000
                    }
                    min={1}
                    max={20}
                    required
                  />
                </label>
                <label>
                  Subscription expiry (UTC date)
                  <input
                    name="expiry"
                    type="date"
                    defaultValue={
                      edit.subscription_expires_at?.slice(0, 10) ?? ""
                    }
                  />
                </label>
                <label>
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={edit.active}
                  />{" "}
                  Institute active
                </label>
                <p>
                  Suspension or expiry blocks institute users. Lowering limits
                  prevents new allocations; it does not delete existing content.
                </p>
                <div>
                  <button className="primary" disabled={busy}>
                    Save institute
                  </button>{" "}
                  <button type="button" onClick={() => setEdit(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}
          <div className="owner-grid">
            <section className="panel">
              <h2>Create institute admin</h2>
              <p>
                Create an email-bound invitation. The admin sets their own
                password during registration.
              </p>
              <form onSubmit={invite}>
                {select()}
                <label>
                  Admin name
                  <input name="name" minLength={2} maxLength={100} required />
                </label>
                <label>
                  Admin email
                  <input name="email" type="email" required />
                </label>
                <button className="primary" disabled={busy}>
                  Create admin invitation
                </button>
              </form>
            </section>
            <section className="panel">
              <h2>Record payment</h2>
              <p>
                For payments already received. This does not charge the
                institute.
              </p>
              <form onSubmit={payment}>
                {select()}
                <label>
                  Amount
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </label>
                <label>
                  Currency
                  <select name="currency">
                    <option>INR</option>
                    <option>USD</option>
                    <option>EUR</option>
                    <option>GBP</option>
                  </select>
                </label>
                <label>
                  Payment date
                  <input
                    name="date"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    required
                  />
                </label>
                <label>
                  Payment reference
                  <input name="reference" maxLength={200} required />
                </label>
                <button className="primary" disabled={busy}>
                  Record received payment
                </button>
              </form>
            </section>
          </div>
          <section className="panel">
            <h2>Administrators and invitations</h2>
            {data.admins.map((a) => (
              <p key={a.id}>
                <b>{a.name}</b> · {a.email} · {name(a.institute_id)} ·{" "}
                {a.status}
              </p>
            ))}
            {data.invitations
              .filter((i) => !i.claimed_by)
              .map((i) => (
                <p key={i.id}>
                  <b>{i.admin_name ?? "Invited admin"}</b> · {i.email} ·{" "}
                  {name(i.institute_id)}
                  <br />
                  Platform ID: <code>{i.id}</code> ·{" "}
                  <a
                    href={`/signup?${new URLSearchParams({ email: i.email, platform_id: i.id, name: i.admin_name ?? "" })}`}
                  >
                    Admin setup link
                  </a>
                </p>
              ))}
          </section>
          <section className="panel">
            <h2>Recent payments</h2>
            {!data.payments.length && <p>No payments recorded.</p>}
            {data.payments.map((p) => (
              <p key={p.id}>
                {name(p.institute_id)} · {p.currency}{" "}
                {(p.amount_minor / 100).toFixed(2)} ·{" "}
                {new Date(p.paid_at).toLocaleDateString()} · {p.reference}
              </p>
            ))}
          </section>
          <section className="panel">
            <h2>Owner activity</h2>
            {data.events.map((e) => (
              <p key={e.id}>
                {e.action} · {new Date(e.created_at).toLocaleString()}
              </p>
            ))}
          </section>
        </>
      )}
    </main>
  );
}

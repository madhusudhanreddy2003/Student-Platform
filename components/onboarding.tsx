"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/client";
export default function Onboarding({
  onCreated,
}: {
  onCreated: () => Promise<void>;
}) {
  const [paid, setPaid] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<{
      signup_url: string;
      email: string;
      platform_id: string;
    } | null>(null),
    [requestId, setRequestId] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = requestId || crypto.randomUUID();
    setRequestId(id);
    setBusy(true);
    setError("");
    try {
      const created = await api("owner/onboarding", "POST", {
        request_id: id,
        name: f.get("institute_name"),
        admin_name: f.get("admin_name"),
        email: f.get("admin_email"),
        plan_type: paid ? "paid" : "trial",
        storage_limit_bytes: Number(f.get("storage")) * 1000000,
        student_limit: Number(f.get("accounts")),
        upload_limit_bytes: Number(f.get("upload")) * 1000000,
        subscription_expires_at: new Date(
          `${f.get("expiry")}T23:59:59.999Z`,
        ).toISOString(),
        ...(paid
          ? {
              amount_minor: Math.round(Number(f.get("amount")) * 100),
              currency: "INR",
              paid_at: new Date(
                `${f.get("payment_date")}T12:00:00Z`,
              ).toISOString(),
              reference: f.get("reference"),
            }
          : {}),
      });
      setResult(created);
      await onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Onboard a new institute</h2>
      <p>
        Create the workspace, assign its administrator, and agree on limits and
        access duration.
      </p>
      {error && <p role="alert">{error}</p>}
      {result ? (
        <div role="status">
          <h3>Workspace and invitation created</h3>
          <p>
            Share this setup link with {result.email}. They choose a password,
            then verify their email by OTP.
          </p>
          <p>
            <a href={result.signup_url}>Admin setup link</a>
          </p>
          <p>
            Platform ID: <code>{result.platform_id}</code>
          </p>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(result.signup_url);
              } catch {
                setError("Copy the setup link using your browser.");
              }
            }}
          >
            Copy setup link
          </button>
          <p>No invitation email was sent automatically.</p>
          <button
            onClick={() => {
              setResult(null);
              setRequestId("");
            }}
          >
            Onboard another institute
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <label>
            Institute name
            <input
              name="institute_name"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label>
            First admin name
            <input name="admin_name" required minLength={2} maxLength={100} />
          </label>
          <label>
            First admin email
            <input name="admin_email" type="email" required />
          </label>
          <label>
            Plan
            <select
              value={paid ? "paid" : "trial"}
              onChange={(e) => setPaid(e.target.value === "paid")}
            >
              <option value="trial">Free trial</option>
              <option value="paid">Paid subscription</option>
            </select>
          </label>
          <label>
            Access expiry (UTC date)
            <input
              name="expiry"
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
            />
          </label>
          <label>
            Storage allowance (MB)
            <input
              name="storage"
              type="number"
              min={1}
              max={1000000}
              defaultValue={300}
              required
            />
          </label>
          <label>
            Assigned-account limit
            <input
              name="accounts"
              type="number"
              min={1}
              max={100000}
              defaultValue={100}
              required
            />
          </label>
          <label>
            Maximum upload (MB)
            <input
              name="upload"
              type="number"
              min={1}
              max={20}
              defaultValue={20}
              required
            />
          </label>
          {paid && (
            <>
              <p>
                Record a payment already received. This form does not charge the
                client.
              </p>
              <label>
                Amount received (INR)
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Payment date
                <input name="payment_date" type="date" required />
              </label>
              <label>
                Receipt reference
                <input name="reference" required maxLength={200} />
              </label>
            </>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Creating…" : "Create client workspace"}
          </button>
        </form>
      )}
    </section>
  );
}

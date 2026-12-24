"use client";
import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Upload,
  Users,
  FolderOpen,
  BookOpen,
  AlertTriangle,
} from "lucide-react";
import { api } from "@/lib/client";
import type { Catalog } from "@/lib/types";
type Row = Record<string, any>;
const tabs = [
  "projects",
  "materials",
  "students",
  "banners",
  "categories",
  "technologies",
  "events",
];
const empty: Record<string, Row> = {
  projects: {
    title: "",
    summary: "",
    category: "Frontend",
    technologies: [],
    problem: "",
    introduction: "",
    requirements: "",
    architecture: "",
    image_paths: [],
    file_path: null,
    published: false,
  },
  materials: {
    title: "",
    description: "",
    technology: "",
    format: "PDF",
    file_path: null,
    published: false,
  },
  banners: {
    title: "",
    body: "",
    html: "",
    kind: "announcement",
    published: false,
    starts_at: null,
    ends_at: null,
  },
  students: { id: "", email: "" },
  categories: { name: "" },
  technologies: { name: "" },
};
export default function Admin({
  demo,
  data,
  setData,
  notify,
}: {
  demo: boolean;
  data: Catalog;
  setData: React.Dispatch<React.SetStateAction<Catalog | null>>;
  notify: (s: string) => void;
}) {
  const [tab, setTab] = useState("projects"),
    [institute, setInstitute] = useState<Row | null>(null),
    [rows, setRows] = useState<Row[]>([]),
    [ids, setIds] = useState<Row[]>([]),
    [edit, setEdit] = useState<Row | null>(null),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [deleteRow, setDeleteRow] = useState<Row | null>(null),
    [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true);
    try {
      if (demo) {
        setRows(
          tab === "students"
            ? [data.profile]
            : tab === "events"
              ? []
              : tab === "categories" || tab === "technologies"
                ? data[tab].map((name) => ({ name }))
                : (data[tab as "projects" | "materials" | "banners"] as Row[]),
        );
      } else {
        setInstitute(await api("admin/institute"));
        const r = await api("admin/" + tab);
        setRows(r.items ?? r.students ?? []);
        setIds(r.platform_ids ?? []);
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
  }, [tab, data]);
  if (!demo && data.profile.role !== "admin")
    return (
      <section className="empty">
        <h1>Administrator access required</h1>
        <p>Your account does not have permission to open this panel.</p>
      </section>
    );
  function update(key: string, value: unknown) {
    setEdit((r) => (r ? { ...r, [key]: value } : r));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    try {
      if (demo) {
        if (tab === "students") {
          notify(
            "Student provisioning needs live Supabase. Demo account remains unchanged.",
          );
          setEdit(null);
          return;
        }
        setData((prev) => {
          if (!prev) return prev;
          const key = tab as "projects" | "materials" | "banners";
          if (tab === "categories" || tab === "technologies") {
            const values = prev[tab];
            return {
              ...prev,
              [tab]: editing
                ? values.map((n) => (n === edit.original_name ? edit.name : n))
                : [...values, edit.name],
            };
          }
          const values = prev[key];
          return {
            ...prev,
            [key]: editing
              ? values.map((r) => (r.id === edit.id ? edit : r))
              : [...values, { ...edit, id: crypto.randomUUID() }],
          };
        });
      } else {
        const payload =
          tab === "students" && editing
            ? {
                id: edit.id,
                name: edit.name,
                phone: edit.phone,
                status: edit.status,
              }
            : edit;
        await api("admin/" + tab, editing ? "PATCH" : "POST", payload);
        await refresh();
        setData(await api("catalog"));
      }
      setEdit(null);
      notify("Changes saved.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!deleteRow) return;
    setBusy(true);
    try {
      if (demo) {
        if (tab === "students")
          throw new Error("The demo student cannot be deleted.");
        setData((prev) => {
          if (!prev) return prev;
          if (tab === "categories" || tab === "technologies")
            return {
              ...prev,
              [tab]: prev[tab].filter((n) => n !== deleteRow.name),
            };
          const key = tab as "projects" | "materials" | "banners";
          return {
            ...prev,
            [key]: prev[key].filter((r) => r.id !== deleteRow.id),
          };
        });
      } else {
        await api("admin/" + tab, "DELETE", deleteRow);
        await refresh();
        setData(await api("catalog"));
      }
      setDeleteRow(null);
      notify("Item deleted.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const field = (key: string, label: string, area = false) => (
    <label key={key}>
      {label}
      {area ? (
        <textarea
          value={edit?.[key] ?? ""}
          rows={key === "architecture" ? 5 : 3}
          onChange={(e) => update(key, e.target.value)}
        />
      ) : (
        <input
          value={edit?.[key] ?? ""}
          required={["title", "name", "email", "id"].includes(key)}
          type={key === "email" ? "email" : "text"}
          onChange={(e) => update(key, e.target.value)}
        />
      )}
    </label>
  );
  const upload = (bucket: string, multiple = false) => (
    <label className="upload-box">
      <Upload size={18} />
      {multiple ? "Add project images" : "Upload protected file"}
      <input
        type="file"
        accept={
          multiple
            ? "image/png,image/jpeg,image/webp"
            : tab === "projects"
              ? ".zip"
              : ".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip"
        }
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          try {
            if (demo)
              throw new Error(
                "Uploads are available after configuring Supabase.",
              );
            const form = new FormData();
            form.set("file", file);
            form.set("bucket", bucket);
            const r = await api("uploads", "POST", form);
            update(
              multiple ? "image_paths" : "file_path",
              multiple ? [...(edit?.image_paths ?? []), r.path] : r.path,
            );
            notify("File uploaded. Save this record to attach it.");
          } catch (e) {
            notify((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">YOUR PLATFORM, AT A GLANCE</span>
        <h1>Admin workspace</h1>
        <p>Give your students the resources to do great things.</p>
      </div>
      {demo && (
        <div className="notice">
          Admin demo — content edits are saved only in this browser. Live
          administration requires an authorized admin account.
        </div>
      )}
      <div className="stats">
        {institute && (
          <div className="panel">
            <span>
              <b>{institute.name}</b>
              {(institute.storage_used_bytes / 1000000).toFixed(1)} /{" "}
              {(institute.storage_limit_bytes / 1000000).toFixed(0)} MB storage
              <br />
              {institute.accounts_used} / {institute.student_limit} assigned
              accounts
              <br />
              Up to {(institute.upload_limit_bytes / 1000000).toFixed(0)} MB per
              upload
            </span>
          </div>
        )}
        <div className="panel">
          <FolderOpen />
          <span>
            <b>{data.projects.length}</b>Published projects
          </span>
        </div>
        <div className="panel">
          <BookOpen />
          <span>
            <b>{data.materials.length}</b>Published resources
          </span>
        </div>
        <div className="panel">
          <Users />
          <span>
            <b>{tab === "students" ? rows.length : "—"}</b>
            {tab === "students"
              ? "Registered students"
              : "Open Students for accounts"}
          </span>
        </div>
      </div>
      <div className="admin-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            className={tab === t ? "selected" : ""}
            onClick={() => setTab(t)}
          >
            {t === "events" ? "Logs & alerts" : t}
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="section-heading">
          <h2>
            {tab === "events"
              ? "System events"
              : tab[0].toUpperCase() + tab.slice(1)}{" "}
            <span>{rows.length}</span>
          </h2>
          {tab !== "events" && (
            <button
              className="primary"
              onClick={() => {
                setEdit(structuredClone(empty[tab]));
                setEditing(false);
              }}
            >
              <Plus size={16} />
              {tab === "students"
                ? "Assign Platform ID"
                : "Add " + tab.replace(/ies$/, "y").replace(/s$/, "")}
            </button>
          )}
        </div>
        {loading ? (
          <p>Loading…</p>
        ) : rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{tab === "events" ? "Event" : "Name"}</th>
                  <th>{tab === "events" ? "Severity / time" : "Details"}</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id ?? r.name ?? i}>
                    <td>
                      <b>{r.title ?? r.name ?? r.action}</b>
                      {r.email && <small>{r.email}</small>}
                    </td>
                    <td>
                      {r.usage_count !== undefined
                        ? `${r.usage_count} linked items`
                        : (r.category ??
                          r.technology ??
                          r.platform_id ??
                          r.kind ??
                          r.severity ??
                          "—")}
                      {r.created_at && tab === "events" && (
                        <small>{new Date(r.created_at).toLocaleString()}</small>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status ${r.severity === "critical" ? "critical" : ""}`}
                      >
                        {r.status ??
                          (r.published === undefined
                            ? (r.severity ?? "Active")
                            : r.published
                              ? "Published"
                              : "Draft")}
                      </span>
                    </td>
                    <td>
                      {tab !== "events" && (
                        <div className="row-actions">
                          <button
                            className="icon-button"
                            aria-label={`Edit ${r.title ?? r.name}`}
                            onClick={() => {
                              setEdit({ ...r, original_name: r.name });
                              setEditing(true);
                            }}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            className="icon-button danger"
                            aria-label={`Delete ${r.title ?? r.name}`}
                            onClick={() => setDeleteRow(r)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <FolderOpen />
            <h3>{tab === "events" ? "No events to show" : "A fresh start"}</h3>
            <p>
              {tab === "events"
                ? "Authentication, downloads, and admin activity will appear here."
                : "Add your first item to get started."}
            </p>
          </div>
        )}
        {tab === "students" && !demo && (
          <>
            <h3>Assigned Platform IDs</h3>
            {ids.map((i) => (
              <p key={i.id}>
                {i.id} · {i.email} ·{" "}
                {i.claimed_by ? "Claimed" : "Available for signup"}
              </p>
            ))}
          </>
        )}
      </section>
      {edit && (
        <div className="modal-backdrop">
          <section
            className="modal admin-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Content editor"
          >
            <button
              className="icon-button close"
              aria-label="Close editor"
              onClick={() => setEdit(null)}
            >
              <X />
            </button>
            <h2>
              {editing ? "Edit" : "Create"}{" "}
              {tab === "students" ? "student / Platform ID" : tab}
            </h2>
            <form onSubmit={save}>
              {["projects", "materials", "banners"].includes(tab) &&
                field("title", "Title")}
              {tab === "projects" && (
                <>
                  {field("summary", "Short summary", true)}
                  {field("source_url", "GitHub repository URL")}
                  <label>
                    Category
                    <select
                      value={edit.category}
                      onChange={(e) => update("category", e.target.value)}
                    >
                      {data.categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Technologies (comma separated)
                    <input
                      value={(edit.technologies ?? []).join(", ")}
                      onChange={(e) =>
                        update(
                          "technologies",
                          e.target.value
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean),
                        )
                      }
                    />
                  </label>
                  {field("problem", "Problem statement", true)}
                  {field("introduction", "Introduction", true)}
                  {field("requirements", "Requirements", true)}
                  {field(
                    "architecture",
                    "Architecture / diagram description",
                    true,
                  )}
                  {upload("project-files")}
                  {upload("project-images", true)}
                  {edit.image_paths?.map((p: string) => (
                    <div className="file-row" key={p}>
                      <small>{p}</small>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          update(
                            "image_paths",
                            edit.image_paths.filter((x: string) => x !== p),
                          )
                        }
                      >
                        Detach
                      </button>
                    </div>
                  ))}
                </>
              )}
              {tab === "materials" && (
                <>
                  {field("description", "Description", true)}
                  {field("technology", "Technology")}
                  <label>
                    Format
                    <select
                      value={edit.format}
                      onChange={(e) => update("format", e.target.value)}
                    >
                      {["PDF", "DOC", "DOCX", "PPT", "PPTX", "TXT", "ZIP"].map(
                        (f) => (
                          <option key={f}>{f}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {upload("study-materials")}
                </>
              )}
              {edit.file_path && (
                <div className="file-row">
                  <small>{edit.file_path}</small>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => update("file_path", null)}
                  >
                    Detach
                  </button>
                </div>
              )}
              {tab === "banners" && (
                <>
                  {field("body", "Message", true)}
                  <label>
                    Placement
                    <select
                      value={edit.kind}
                      onChange={(e) => update("kind", e.target.value)}
                    >
                      <option value="announcement">News & updates</option>
                      <option value="banner">Student dashboard banner</option>
                      <option value="popup">Post-login popup</option>
                    </select>
                  </label>
                  {field("html", "Optional HTML (sanitized; popup only)", true)}
                  <small>
                    Only basic text formatting and safe links are accepted.
                    Scripts are removed.
                  </small>
                  {["starts_at", "ends_at"].map((k) => (
                    <label key={k}>
                      {k === "starts_at" ? "Publish from" : "Publish until"}
                      <input
                        type="datetime-local"
                        value={
                          edit[k]
                            ? new Date(
                                new Date(edit[k]).getTime() -
                                  new Date(edit[k]).getTimezoneOffset() * 60000,
                              )
                                .toISOString()
                                .slice(0, 16)
                            : ""
                        }
                        onChange={(e) =>
                          update(
                            k,
                            e.target.value
                              ? new Date(e.target.value).toISOString()
                              : null,
                          )
                        }
                      />
                    </label>
                  ))}
                </>
              )}
              {tab === "students" &&
                (editing ? (
                  <>
                    {field("name", "Full name")}
                    {field("phone", "Phone number")}
                    <label>
                      Account status
                      <select
                        value={edit.status}
                        onChange={(e) => update("status", e.target.value)}
                      >
                        {edit.status === "pending" && (
                          <option value="pending">
                            Pending email verification
                          </option>
                        )}
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </label>
                    <p>
                      Email: {edit.email}
                      <br />
                      Platform ID: {edit.platform_id}
                    </p>
                  </>
                ) : (
                  <>
                    {field("id", "Manually assigned Platform ID")}
                    {field("email", "Student email")}
                    <p>
                      The student must use this email and ID when registering.
                    </p>
                  </>
                ))}
              {["categories", "technologies"].includes(tab) &&
                field("name", "Name")}
              {["projects", "materials", "banners"].includes(tab) && (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={edit.published}
                    onChange={(e) => update("published", e.target.checked)}
                  />
                  Published to students
                </label>
              )}
              <button className="primary full" disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
              </button>
            </form>
          </section>
        </div>
      )}
      {deleteRow && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm deletion"
          >
            <AlertTriangle size={30} />
            <h2>Delete this item?</h2>
            <p>
              {deleteRow.title ?? deleteRow.name} will be removed. This cannot
              be undone.
            </p>
            <div className="detail-actions">
              <button className="secondary" onClick={() => setDeleteRow(null)}>
                Cancel
              </button>
              <button
                className="primary danger-bg"
                disabled={busy}
                onClick={remove}
              >
                Delete item
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

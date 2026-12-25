"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  Code2,
  Download,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User,
  X,
  Plus,
  FileText,
  Terminal,
  Layers,
  Database,
  Palette,
  Globe,
  Upload,
  Trash2,
} from "lucide-react";
import { demoCatalog } from "@/lib/demo";
import { filterProjects } from "@/lib/validation";
import { api } from "@/lib/client";
import type { Catalog, Project, Material } from "@/lib/types";
import Admin from "./admin";

const artNames = [
  "campus",
  "portfolio",
  "task",
  "commerce",
  "library",
  "learning",
];
function ProjectArt({
  project,
  index = 0,
}: {
  project: Project;
  index?: number;
}) {
  const kind = artNames[index % artNames.length];
  return (
    <div className={`project-art art-${kind}`} aria-hidden="true">
      <div className="art-grid" />
      {kind === "campus" ? (
        <div className="mini-window">
          <div className="mini-top">
            <span className="mini-logo">c.</span>campus<span>● ● ●</span>
          </div>
          <div className="mini-columns">
            <div className="mini-side">
              ▦<br />◷<br />♧
            </div>
            <div>
              <b>Your campus. Connected.</b>
              <div className="mini-banner">
                Find your people <ArrowUpRight size={16} />
              </div>
              <div className="mini-tiles">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </div>
      ) : kind === "portfolio" ? (
        <div className="portfolio-preview">
          <span>DESIGNER & DEVELOPER</span>
          <strong>
            Ideas into
            <br />
            <em>experiences.</em>
          </strong>
          <div className="orb" />
          <small>SELECTED WORK ↗</small>
        </div>
      ) : kind === "task" ? (
        <div className="task-preview">
          <b>
            taskflow <span>Workspace / Projects</span>
          </b>
          <div className="kanban">
            {["To do", "In progress", "Done"].map((s, i) => (
              <div key={s}>
                <small>● {s}</small>
                <article>
                  <i />
                  <i />
                  <span className={"dot d" + i} />
                </article>
                <article>
                  <i />
                  <i />
                </article>
              </div>
            ))}
          </div>
        </div>
      ) : kind === "commerce" ? (
        <div className="code-preview">
          <Terminal size={24} />
          <code>
            <span>GET</span> /api/products
            <br />
            <br />
            {"{"}
            <br />　<span>"status"</span>: "success",
            <br />　<span>"data"</span>: [ ... ]<br />
            {"}"}
          </code>
        </div>
      ) : kind === "library" ? (
        <div className="db-preview">
          <Database size={48} />
          <div>
            books <span>↔</span> members
            <br />
            <i>id　 title　 author　 status</i>
          </div>
        </div>
      ) : (
        <div className="learning-preview">
          <BookOpen size={30} />
          <strong>
            A little learning.
            <br />A lot of possibility.
          </strong>
          <span>Continue your journey →</span>
        </div>
      )}
    </div>
  );
}
function ImageAsset({
  path,
  bucket,
  alt,
}: {
  path: string;
  bucket: string;
  alt: string;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    api("images", "POST", { path, bucket })
      .then((r) => {
        if (active) setUrl(r.url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path, bucket]);
  return url ? (
    <img
      className={bucket === "avatars" ? "avatar-img" : "sample-image"}
      src={url}
      alt={alt}
    />
  ) : (
    <span>{bucket === "avatars" ? <User size={20} /> : alt}</span>
  );
}
export default function Platform({ demo }: { demo: boolean }) {
  const router = useRouter(),
    pathname = usePathname();
  const [data, setData] = useState<Catalog | null>(demo ? demoCatalog : null),
    [ready, setReady] = useState(false),
    [dark, setDark] = useState(false),
    [menu, setMenu] = useState(false),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("All projects"),
    [technology, setTechnology] = useState(""),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [download, setDownload] = useState<{
      id: string;
      title: string;
      challenge_id?: string;
    } | null>(null),
    [code, setCode] = useState(""),
    [popup, setPopup] = useState(false),
    [sort, setSort] = useState("featured");
  const notify = (message: string) => setToast(message);
  async function load() {
    if (!demo) {
      try {
        const catalog = await api("catalog");
        if (catalog.profile.role === "owner") router.replace("/owner");
        setData(catalog);
      } catch (e) {
        setData(null);
        if (!pathname.startsWith("/login") && !pathname.startsWith("/signup"))
          router.replace("/login");
      }
    }
    setReady(true);
  }
  useEffect(() => {
    if (demo) {
      try {
        const saved = localStorage.getItem("sp-demo-v1");
        if (saved) setData({ ...demoCatalog, ...JSON.parse(saved) });
      } catch {}
      setReady(true);
    } else {
      load();
    }
    const theme = localStorage.getItem("sp-theme");
    setDark(theme === "dark");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("sp-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (demo && ready && data)
      localStorage.setItem("sp-demo-v1", JSON.stringify(data));
  }, [data, demo, ready]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 5000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    setMenu(false);
  }, [pathname]);
  const page = pathname.split("/")[1] || "projects",
    projectId = pathname.split("/")[2],
    isAuth = page === "login" || page === "signup";
  async function favorite(id: string, kind: "project" | "material") {
    if (!data) return;
    const key = `${kind}:${id}`,
      saved = !data.favorites.includes(key);
    try {
      if (!demo) await api("favorites", "POST", { item_id: id, kind, saved });
      setData((d) =>
        d
          ? {
              ...d,
              favorites: saved
                ? [...d.favorites, key]
                : d.favorites.filter((x) => x !== key),
            }
          : d,
      );
      notify(saved ? "Added to your favorites" : "Removed from favorites");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  async function requestDownload(p: Project) {
    setBusy(true);
    try {
      const r = demo
        ? {}
        : await api("downloads/request", "POST", { item_id: p.id });
      setDownload({ id: p.id, title: p.title, ...r });
      setCode("");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function verifyDownload(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (demo) {
        if (code !== "123456") throw new Error("For this demo, enter 123456.");
        const blob = new Blob(
          [
            `Student Platform — demo download\n\n${download?.title}\n\nThis is a demonstration receipt, not a project archive. Upload a ZIP through the live admin panel to enable real project downloads.`,
          ],
          { type: "text/plain" },
        );
        const url = URL.createObjectURL(blob),
          a = document.createElement("a");
        a.href = url;
        a.download = "demo-download.txt";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const r = await api("downloads/verify", "POST", {
          challenge_id: download?.challenge_id,
          code,
        });
        window.location.assign(r.url);
      }
      setDownload(null);
      notify("Download authorized. Your file is ready.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function materialDownload(m: Material) {
    try {
      if (demo) {
        notify(
          "Sample resource — upload a real document in the live admin panel to download.",
        );
        return;
      }
      const r = await api("materials/download", "POST", { item_id: m.id });
      window.location.assign(r.url);
    } catch (e) {
      notify((e as Error).message);
    }
  }
  const auth = (
    <Auth
      demo={demo}
      signup={page === "signup"}
      onSuccess={async (next) => {
        await load();
        setPopup(true);
        router.push(next ?? "/projects");
      }}
      notify={notify}
    />
  );
  if (!ready)
    return (
      <div className="loading">
        <GraduationCap size={40} />
        Opening your workspace…
      </div>
    );
  if (isAuth || !data)
    return (
      <>
        {auth}
        {toast && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </>
    );
  const current = data.projects.find((p) => p.id === projectId && p.published),
    isAdmin = page === "admin";
  let projects = filterProjects(
    data.projects.filter((p) => p.published),
    query,
    category,
    technology,
  );
  if (page === "favorites")
    projects = projects.filter((p) =>
      data.favorites.includes(`project:${p.id}`),
    );
  if (sort === "az")
    projects = [...projects].sort((a, b) => a.title.localeCompare(b.title));
  const materials = data.materials.filter(
    (m) =>
      m.published &&
      (page !== "favorites" || data.favorites.includes(`material:${m.id}`)) &&
      `${m.title} ${m.technology}`.toLowerCase().includes(query.toLowerCase()),
  );
  const banner = data.banners.find((b) => b.kind === "banner" && b.published),
    pop = data.banners.find((b) => b.kind === "popup" && b.published);
  const nav = [
    { id: "projects", label: "Explore projects", icon: LayoutDashboard },
    { id: "favorites", label: "Favorites", icon: Bookmark },
    { id: "materials", label: "Study materials", icon: BookOpen },
    { id: "announcements", label: "News & updates", icon: Globe },
  ];
  const card = (p: Project) => (
    <article className="project-card" key={p.id}>
      <button
        className="art-button"
        onClick={() => router.push(`/projects/${p.id}`)}
        aria-label={`Open ${p.title}`}
      >
        {p.image_paths?.length && !demo ? (
          <ImageAsset
            path={p.image_paths[0]}
            bucket="project-images"
            alt={p.title}
          />
        ) : (
          <ProjectArt project={p} index={data.projects.indexOf(p)} />
        )}
      </button>
      <div className="card-body">
        <div className="card-eyebrow">
          <span>{p.category}</span>
          <button
            className={`icon-button save ${data.favorites.includes(`project:${p.id}`) ? "saved" : ""}`}
            aria-label={`Save ${p.title}`}
            aria-pressed={data.favorites.includes(`project:${p.id}`)}
            onClick={() => favorite(p.id, "project")}
          >
            <Bookmark size={18} />
          </button>
        </div>
        <button
          className="title-button"
          onClick={() => router.push(`/projects/${p.id}`)}
        >
          {p.title}
          <ArrowUpRight size={20} />
        </button>
        <p>{p.summary}</p>
        <div className="tags">
          {p.technologies.slice(0, 3).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </article>
  );
  return (
    <div className="app-shell">
      <div
        className={`mobile-scrim ${menu ? "open" : ""}`}
        onClick={() => setMenu(false)}
      />
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <a className="brand" href="/projects">
          <span className="brand-icon">
            <GraduationCap size={24} />
          </span>
          <span>
            student<span className="brand-dot">.</span>
            <small>BUILD YOUR NEXT CHAPTER</small>
          </span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              className={page === n.id ? "active" : ""}
              onClick={() => {
                setQuery("");
                router.push("/" + n.id);
              }}
            >
              <n.icon size={19} />
              {n.label}
              {n.id === "favorites" && (
                <span className="nav-count">{data.favorites.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-tip">
          <span className="tip-icon">
            <Sparkles size={18} />
          </span>
          <b>Small steps. Big possibilities.</b>
          <p>Your next project could be the start of something great.</p>
          <button
            onClick={() => {
              setQuery("");
              setCategory("All projects");
              router.push("/projects");
            }}
          >
            Find your next project <ArrowRight size={16} />
          </button>
        </div>
        <div className="sidebar-bottom">
          {data.profile.is_owner && (
            <button onClick={() => router.push("/owner")}>
              <ShieldCheck size={18} />
              Super Admin
            </button>
          )}
          {(demo || data.profile.role === "admin") && (
            <button
              onClick={() => router.push("/admin")}
              className={isAdmin ? "active" : ""}
            >
              <ShieldCheck size={18} />
              {demo ? "Admin demo" : "Admin panel"}
            </button>
          )}
          <button onClick={() => router.push("/profile")}>
            <User size={18} />
            My profile
          </button>
          <button
            onClick={async () => {
              try {
                if (!demo) await api("auth/logout", "POST");
                else sessionStorage.removeItem("sp-demo-session");
                router.push("/login");
                if (!demo) setData(null);
              } catch (e) {
                notify((e as Error).message);
              }
            }}
          >
            <LogOut size={18} />
            Log out
          </button>
          <button
            className="sidebar-person"
            onClick={() => router.push("/profile")}
          >
            <span className="avatar">
              {data.profile.photo_path ? (
                <ImageAsset
                  bucket="avatars"
                  path={data.profile.photo_path}
                  alt="Your profile"
                />
              ) : (
                data.profile.name
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")
              )}
            </span>
            <span>
              <b>{data.profile.name}</b>
              <small>{data.profile.platform_id}</small>
            </span>
            <ChevronDown size={14} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb">
              Workspace <span>/</span>{" "}
              <b>
                {isAdmin
                  ? "Admin panel"
                  : page === "profile"
                    ? "My profile"
                    : (nav.find((n) => n.id === page)?.label ??
                      "Explore projects")}
              </b>
            </span>
          </div>
          <div className="top-actions">
            {demo && (
              <span className="demo-label">
                <span />
                Demo workspace
              </span>
            )}
            <button
              className="icon-button"
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="avatar small"
              aria-label="Open profile"
              onClick={() => router.push("/profile")}
            >
              {data.profile.name[0]}
            </button>
          </div>
        </header>
        <div className="content">
          {isAdmin ? (
            <Admin demo={demo} data={data} setData={setData} notify={notify} />
          ) : page === "profile" ? (
            <ProfileEditor
              demo={demo}
              data={data}
              setData={setData}
              notify={notify}
            />
          ) : page === "announcements" ? (
            <>
              <div className="page-heading">
                <div className="eyebrow">STAY IN THE LOOP</div>
                <h1>News & updates</h1>
                <p>Fresh ideas and the latest from your learning community.</p>
              </div>
              {data.banners
                .filter((b) => b.kind === "announcement")
                .map((b) => (
                  <article key={b.id} className="panel announcement">
                    <span className="round-icon">
                      <Globe />
                    </span>
                    <div>
                      <h2>{b.title}</h2>
                      <p>{b.body}</p>
                    </div>
                  </article>
                ))}
              {!data.banners.some((b) => b.kind === "announcement") && (
                <Empty
                  title="You're all caught up"
                  text="New announcements will appear here."
                />
              )}
            </>
          ) : page === "projects" && projectId ? (
            current ? (
              <>
                <button
                  className="text-button back"
                  onClick={() => router.push("/projects")}
                >
                  ← Back to projects
                </button>
                <div className="detail-hero">
                  <div>
                    <span className="eyebrow">{current.category} PROJECT</span>
                    <h1>{current.title}</h1>
                    <p>{current.summary}</p>
                    <div className="tags">
                      {current.technologies.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                    <div className="detail-actions">
                      {current.source_url && (
                        <a
                          className="secondary"
                          href={current.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View on GitHub <ArrowUpRight size={16} />
                        </a>
                      )}
                      {(!current.source_url ||
                        current.has_file ||
                        current.file_path) && (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => requestDownload(current)}
                        >
                          <Download size={18} />
                          Download project
                        </button>
                      )}
                      <button
                        className="secondary"
                        onClick={() => favorite(current.id, "project")}
                      >
                        <Bookmark size={18} />
                        {data.favorites.includes(`project:${current.id}`)
                          ? "Saved"
                          : "Save project"}
                      </button>
                    </div>
                    <small>
                      <ShieldCheck size={14} />
                      Protected with a separate email verification code
                    </small>
                  </div>
                  <ProjectArt
                    project={current}
                    index={data.projects.indexOf(current)}
                  />
                </div>
                <div className="detail-sections">
                  {[
                    ["The problem", current.problem],
                    ["Introduction", current.introduction],
                    ["Project summary", current.summary],
                    ["What you’ll need", current.requirements],
                    ["Architecture", current.architecture],
                  ].map(([title, body]) => (
                    <section className="panel" key={title}>
                      <h2>{title}</h2>
                      <p className="preserve">
                        {body ||
                          "Information will be added by your administrator."}
                      </p>
                    </section>
                  ))}
                </div>
                {!!current.image_paths?.length && (
                  <section className="panel">
                    <h2>Project gallery</h2>
                    <div className="gallery">
                      {current.image_paths.map((path) => (
                        <ImageAsset
                          key={path}
                          path={path}
                          bucket="project-images"
                          alt={current.title + " sample"}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <Empty
                title="Project not found"
                text="This project may have been removed or unpublished."
              />
            )
          ) : (
            <>
              <div className="page-heading">
                <div className="eyebrow">
                  {page === "favorites"
                    ? "YOUR PERSONAL COLLECTION"
                    : page === "materials"
                      ? "A LITTLE KNOWLEDGE GOES A LONG WAY"
                      : "LEARN. BUILD. MAKE IT YOURS."}
                </div>
                <h1>
                  {page === "favorites"
                    ? "Keep your inspiration close."
                    : page === "materials"
                      ? "Your learning, a little clearer."
                      : "Find your next great project."}
                </h1>
                <p>
                  {page === "favorites"
                    ? "Projects and resources you’ve saved, all in one place."
                    : page === "materials"
                      ? "Thoughtful resources to help you understand more and build with confidence."
                      : "Explore real-world projects, put your skills to work, and create something that matters."}
                </p>
              </div>
              {page === "projects" && banner && (
                <section className="hero-banner">
                  <div>
                    <div className="hero-kicker">
                      <span />
                      YOUR IDEAS, BROUGHT TO LIFE
                    </div>
                    <h2>{banner.title}</h2>
                    <p>{banner.body}</p>
                    <button
                      onClick={() =>
                        document.getElementById("project-search")?.focus()
                      }
                    >
                      Explore the collection <ArrowUpRight size={18} />
                    </button>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <div className="orbit orbit-one" />
                    <div className="orbit orbit-two" />
                    <div className="floating-tile tile-code">
                      <Code2 size={37} />
                    </div>
                    <div className="floating-tile tile-layers">
                      <Layers size={35} />
                    </div>
                    <div className="floating-tile tile-terminal">
                      <Terminal size={28} />
                    </div>
                    <span className="spark spark-one">✧</span>
                    <span className="spark spark-two">+</span>
                    <span className="hero-label">THINK IT. BUILD IT.</span>
                  </div>
                </section>
              )}
              <div className="section-heading">
                <h2>
                  {page === "favorites"
                    ? "Saved for later"
                    : page === "materials"
                      ? "Study materials"
                      : "Explore projects"}{" "}
                  <span>
                    {page === "materials" ? materials.length : projects.length}
                  </span>
                </h2>
                <span className="subtle">
                  {page === "projects"
                    ? "A starting point for every ambition."
                    : "Make room for your next idea."}
                </span>
              </div>
              <div className="filter-bar">
                <label className="search">
                  <Search size={19} />
                  <input
                    id="project-search"
                    aria-label="Search projects or materials"
                    placeholder={
                      page === "materials"
                        ? "Search study materials…"
                        : "Search projects, technologies, or ideas…"
                    }
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      className="icon-button"
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                    >
                      <X size={15} />
                    </button>
                  )}
                </label>
                {page !== "materials" && (
                  <label className="sort">
                    <SlidersHorizontal size={17} />
                    <select
                      aria-label="Sort projects"
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="featured">Recently added</option>
                      <option value="az">Name: A–Z</option>
                    </select>
                  </label>
                )}
              </div>
              {page !== "materials" && (
                <>
                  <div className="categories">
                    {["All projects", ...data.categories].map((c, i) => {
                      const Icon = [
                        FolderOpen,
                        Code2,
                        Terminal,
                        Database,
                        Layers,
                        Palette,
                      ][i % 6];
                      return (
                        <button
                          key={c}
                          className={category === c ? "selected" : ""}
                          onClick={() => {
                            setCategory(c);
                            setTechnology("");
                          }}
                        >
                          <Icon size={16} />
                          {c}
                        </button>
                      );
                    })}
                  </div>
                  <div className="results-line">
                    <span>
                      {projects.length}{" "}
                      {projects.length === 1 ? "project" : "projects"} to
                      inspire your next build
                    </span>
                    <label>
                      Technology{" "}
                      <select
                        aria-label="Filter by technology"
                        value={technology}
                        onChange={(e) => setTechnology(e.target.value)}
                      >
                        <option value="">All technologies</option>
                        {data.technologies.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="project-grid">{projects.map(card)}</div>
                  {!projects.length && (
                    <div>
                      <Empty
                        title={
                          page === "favorites"
                            ? "Your collection starts here"
                            : data.projects.length
                              ? "No matching projects"
                              : "No projects published yet"
                        }
                        text={
                          page === "favorites"
                            ? "Save projects to find them here."
                            : data.projects.length
                              ? "Clear your filters to explore all available projects."
                              : data.profile.role === "admin"
                                ? "Add a project and publish it from the admin panel to make it available here."
                                : "Your administrator will add projects here soon."
                        }
                      />
                      {page !== "favorites" &&
                        (data.projects.length ? (
                          <button
                            className="text-button"
                            onClick={() => {
                              setQuery("");
                              setCategory("All projects");
                              setTechnology("");
                            }}
                          >
                            Clear filters
                          </button>
                        ) : data.profile.role === "admin" ? (
                          <a className="text-button" href="/admin">
                            Add your first project <ArrowRight size={16} />
                          </a>
                        ) : null)}
                    </div>
                  )}
                </>
              )}
              {(page === "materials" || page === "favorites") && (
                <div className="materials-grid">
                  {materials.map((m) => (
                    <article className="panel material-card" key={m.id}>
                      <div className="material-icon">
                        <FileText size={28} />
                        <small>{m.format}</small>
                      </div>
                      <div>
                        <span className="eyebrow">{m.technology}</span>
                        <h3>{m.title}</h3>
                        <p>{m.description}</p>
                      </div>
                      <div className="material-actions">
                        <button
                          className="text-button"
                          onClick={() => materialDownload(m)}
                        >
                          Download <Download size={16} />
                        </button>
                        <button
                          className={`icon-button ${data.favorites.includes(`material:${m.id}`) ? "saved" : ""}`}
                          aria-label={`Save ${m.title}`}
                          aria-pressed={data.favorites.includes(
                            `material:${m.id}`,
                          )}
                          onClick={() => favorite(m.id, "material")}
                        >
                          <Bookmark size={18} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {page === "materials" && !materials.length && (
                <Empty
                  title="No study materials yet"
                  text={
                    data.profile.role === "admin"
                      ? "Upload and publish a document in the admin panel to make it available here."
                      : "Published study materials will appear here."
                  }
                />
              )}
              <footer className="page-footer">
                <span>
                  <GraduationCap size={16} /> A space to learn. A place to
                  build.
                </span>
                <span>Made for curious minds.</span>
              </footer>
            </>
          )}
        </div>
      </main>
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
      {download && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-title"
          >
            <button
              className="icon-button close"
              aria-label="Close download verification"
              onClick={() => setDownload(null)}
            >
              <X />
            </button>
            <span className="round-icon">
              <ShieldCheck size={30} />
            </span>
            <h2 id="download-title">One last step. Then it’s yours.</h2>
            <p>
              {demo
                ? "Demo only: use 123456. No email is sent. This downloads a demonstration receipt."
                : `We sent a download code to ${data.profile.email}. It expires in 5 minutes.`}
            </p>
            <b>{download.title}</b>
            <form onSubmit={verifyDownload}>
              <label>
                Download verification code
                <input
                  className="otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  autoFocus
                />
              </label>
              <button className="primary full" disabled={busy}>
                {busy ? "Verifying…" : "Verify & download"}
                <Download size={17} />
              </button>
            </form>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                const p = data.projects.find((x) => x.id === download.id);
                if (p) requestDownload(p);
              }}
            >
              Send a new code
            </button>
            <small>Download codes cannot be used to sign in.</small>
          </section>
        </div>
      )}
      {popup && pop && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Welcome announcement"
          >
            <h2>{pop.title}</h2>
            <p>{pop.body}</p>
            {pop.html && (
              <iframe
                title="Announcement content"
                sandbox=""
                srcDoc={pop.html}
              />
            )}
            <button className="primary" onClick={() => setPopup(false)}>
              Let’s get started <ArrowRight size={16} />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <FolderOpen size={32} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
function Auth({
  demo,
  signup,
  onSuccess,
  notify,
}: {
  demo: boolean;
  signup: boolean;
  onSuccess: (next?: string) => void;
  notify: (s: string) => void;
}) {
  const [challenge, setChallenge] = useState<{
      challenge_id: string;
      purpose: string;
    } | null>(null),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  const [invitation, setInvitation] = useState<Record<string, string>>({});
  useEffect(() => {
    setInvitation(
      Object.fromEntries(new URLSearchParams(window.location.search)),
    );
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      if (demo) {
        if (challenge) {
          if (values.code !== "123456")
            throw new Error("Use 123456 for the demo.");
          onSuccess();
        } else {
          setChallenge({
            challenge_id: "demo",
            purpose: signup ? "signup" : "login",
          });
        }
        return;
      }
      if (challenge) {
        const verified = await api("auth/verify", "POST", {
          ...challenge,
          code: values.code,
        });
        onSuccess(verified.next);
      } else
        setChallenge(
          await api(signup ? "auth/register" : "auth/login", "POST", values),
        );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-story">
        <a className="brand" href="/projects">
          <span className="brand-icon">
            <GraduationCap />
          </span>
          <span>student.</span>
        </a>
        <div>
          <span className="eyebrow">BUILD YOUR NEXT CHAPTER</span>
          <h1>
            Big ideas start
            <br />
            with a little
            <br />
            <em>curiosity.</em>
          </h1>
          <p>
            Your space to discover, learn, and build.
            <br />
            One project at a time.
          </p>
          <div className="auth-symbol">
            <Code2 size={80} />
          </div>
        </div>
        <small>A community of curious minds and future builders.</small>
      </section>
      <section className="auth-form">
        <div>
          {demo && (
            <span className="demo-label">
              Demo mode · no real account or email
            </span>
          )}
          <span className="round-icon">
            <GraduationCap size={28} />
          </span>
          <h1>
            {challenge
              ? "Check your inbox."
              : signup
                ? "Your next chapter starts here."
                : "Good to see you again."}
          </h1>
          <p>
            {challenge
              ? demo
                ? "Enter 123456 to explore the demo."
                : "Enter the six-digit code sent to your email."
              : signup
                ? "Register with the Platform ID assigned by your administrator."
                : "Sign in to pick up where your curiosity left off."}
          </p>
          <form onSubmit={submit} key={String(signup) + String(!!challenge)}>
            {challenge ? (
              <label>
                Verification code
                <input
                  name="code"
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                />
              </label>
            ) : (
              <>
                {signup && (
                  <>
                    <label>
                      Full name
                      <input
                        name="name"
                        defaultValue={invitation.name ?? ""}
                        required
                        minLength={2}
                        autoComplete="name"
                      />
                    </label>
                    <label>
                      Phone number
                      <input name="phone" type="tel" autoComplete="tel" />
                    </label>
                    <label>
                      Assigned Platform ID
                      <input
                        name="platform_id"
                        defaultValue={invitation.platform_id ?? ""}
                        required
                        placeholder="Your admin-provided ID"
                      />
                    </label>
                  </>
                )}
                <label>
                  Email address
                  <input
                    name="email"
                    defaultValue={invitation.email ?? ""}
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete={signup ? "new-password" : "current-password"}
                    placeholder="At least 12 characters"
                  />
                </label>
              </>
            )}
            <button className="primary full" disabled={busy}>
              {busy
                ? "Please wait…"
                : challenge
                  ? "Verify & continue"
                  : signup
                    ? "Create your account"
                    : "Continue securely"}
              <ArrowRight size={18} />
            </button>
          </form>
          {challenge ? (
            <>
              <button
                className="text-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    if (!demo) {
                      const r = await api("auth/resend", "POST", {
                        challenge_id: challenge.challenge_id,
                      });
                      setChallenge({ ...challenge, ...r });
                    }
                    notify(
                      demo ? "Demo code: 123456" : "A new code has been sent.",
                    );
                  } catch (e) {
                    notify((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Resend verification code
              </button>
              <button
                className="text-button"
                onClick={() => setChallenge(null)}
              >
                Start again
              </button>
            </>
          ) : (
            <p>
              {signup ? "Already a member?" : "New here?"}{" "}
              <button
                className="text-button"
                onClick={() => router.push(signup ? "/login" : "/signup")}
              >
                {signup ? "Sign in" : "Create an account"}
              </button>
            </p>
          )}
          {demo && (
            <button className="secondary full" onClick={() => onSuccess()}>
              Explore the demo workspace
            </button>
          )}
          <small>
            <ShieldCheck size={14} />
            Your account. Your resources. Securely yours.
          </small>
        </div>
      </section>
    </main>
  );
}
function ProfileEditor({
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
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">A LITTLE ABOUT YOU</span>
        <h1>Make yourself at home.</h1>
        <p>Manage your personal details and profile photo.</p>
      </div>
      <section className="panel profile-panel">
        <div className="profile-photo">
          <span className="avatar large">
            {data.profile.photo_path ? (
              <ImageAsset
                path={data.profile.photo_path}
                bucket="avatars"
                alt="Your photo"
              />
            ) : (
              <User size={40} />
            )}
          </span>
          <div>
            <h2>{data.profile.name}</h2>
            <p>{data.profile.platform_id}</p>
            <label className="text-button">
              <Upload size={16} />
              Upload / replace photo
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (demo) {
                      notify(
                        "Photo uploads require live storage configuration.",
                      );
                      return;
                    }
                    const f = new FormData();
                    f.set("file", file);
                    f.set("bucket", "avatars");
                    const r = await api("uploads", "POST", f);
                    setData((d) =>
                      d
                        ? {
                            ...d,
                            profile: { ...d.profile, photo_path: r.path },
                          }
                        : d,
                    );
                    notify("Profile photo updated.");
                  } catch (e) {
                    notify((e as Error).message);
                  }
                }}
              />
            </label>
            {data.profile.photo_path && (
              <button
                className="text-button danger"
                onClick={async () => {
                  try {
                    await api("profile/photo", "DELETE");
                    setData((d) =>
                      d
                        ? { ...d, profile: { ...d.profile, photo_path: null } }
                        : d,
                    );
                  } catch (e) {
                    notify((e as Error).message);
                  }
                }}
              >
                <Trash2 size={15} />
                Remove photo
              </button>
            )}
          </div>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              values = {
                name: String(f.get("name")),
                phone: String(f.get("phone")),
              };
            setBusy(true);
            try {
              if (!demo) await api("profile", "PATCH", values);
              setData((d) =>
                d ? { ...d, profile: { ...d.profile, ...values } } : d,
              );
              notify("Your profile has been updated.");
            } catch (e) {
              notify((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid">
            <label>
              Full name
              <input
                name="name"
                defaultValue={data.profile.name}
                minLength={2}
                maxLength={100}
                required
              />
            </label>
            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                defaultValue={data.profile.phone}
              />
            </label>
            <label>
              Email address
              <input value={data.profile.email} readOnly />
            </label>
            <label>
              Platform ID
              <input value={data.profile.platform_id} readOnly />
            </label>
          </div>
          <p className="subtle">
            Email and Platform ID are managed by your administrator.
          </p>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
            <Check size={17} />
          </button>
        </form>
      </section>
    </>
  );
}

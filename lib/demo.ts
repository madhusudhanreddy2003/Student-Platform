import type { Catalog, Project } from "./types";
const project = (
  id: string,
  title: string,
  category: string,
  technologies: string[],
  summary: string,
): Project => ({
  id,
  title,
  category,
  technologies,
  summary,
  published: true,
  problem:
    "Turn a real-world workflow into a reliable, accessible digital experience. Reduce manual work while keeping information organized and easy to find.",
  introduction:
    summary +
    " Build the complete experience, from a thoughtful interface to practical data handling.",
  requirements:
    "Node.js 22+\nA code editor and Git\nBasic knowledge of the listed technologies\nA local development environment",
  architecture:
    "Browser interface → application services → data storage. Keep presentation, validation, and persistence separated into focused modules.",
  image_paths: [],
});
export const demoCatalog: Catalog = {
  profile: {
    id: "demo-student",
    name: "Alex Morgan",
    email: "alex@example.com",
    phone: "+91 90000 00000",
    platform_id: "STU-2026-001",
    role: "student",
    status: "active",
  },
  projects: [
    project(
      "campus-connect",
      "Campus Connect",
      "Full Stack",
      ["Next.js", "React", "PostgreSQL"],
      "A connected campus, one conversation at a time. Build a student community with events, groups, and shared resources.",
    ),
    project(
      "portfolio-studio",
      "Portfolio Studio",
      "Frontend",
      ["React", "CSS"],
      "Let your work do the talking. Create a personal portfolio with rich case studies and a beautifully responsive layout.",
    ),
    project(
      "taskflow",
      "Taskflow",
      "Full Stack",
      ["Next.js", "TypeScript"],
      "Bring clarity to busy days. Plan projects, organize tasks, and track your team’s progress in one workspace.",
    ),
    project(
      "commerce-api",
      "Commerce API",
      "Backend",
      ["Node.js", "PostgreSQL"],
      "The engine behind a modern storefront. Explore product catalogs, inventory management, and order workflows.",
    ),
    project(
      "library-system",
      "Library Manager",
      "Database",
      ["PostgreSQL", "SQL"],
      "Make every book easy to find. Design a relational database for collections, memberships, and lending.",
    ),
    project(
      "learning-space",
      "Learning Space",
      "UI/UX",
      ["Figma", "CSS"],
      "Design a calmer way to learn. A research-led learning experience with clear journeys and accessible components.",
    ),
  ],
  materials: [
    {
      id: "react-guide",
      title: "The practical React handbook",
      description:
        "Components, hooks, and patterns you can use in your next project.",
      format: "PDF",
      technology: "React",
      published: true,
    },
    {
      id: "sql-notes",
      title: "SQL, one query at a time",
      description:
        "A focused reference for relational thinking and everyday queries.",
      format: "PDF",
      technology: "SQL",
      published: true,
    },
    {
      id: "design-notes",
      title: "Design systems essentials",
      description:
        "Build consistent interfaces with reusable design foundations.",
      format: "PPTX",
      technology: "Figma",
      published: true,
    },
  ],
  banners: [
    {
      id: "welcome",
      title: "Your next big idea starts here.",
      body: "Explore hands-on projects, sharpen your skills, and build something you’re proud of.",
      kind: "banner",
      published: true,
    },
    {
      id: "news",
      title: "Build together. Learn faster.",
      body: "Start with a project, save useful resources, and make a little progress every day.",
      kind: "announcement",
      published: true,
    },
  ],
  categories: ["Frontend", "Backend", "Database", "Full Stack", "UI/UX"],
  technologies: [
    "React",
    "Next.js",
    "TypeScript",
    "HTML",
    "CSS",
    "JavaScript",
    "Node.js",
    "PostgreSQL",
    "SQL",
    "Python",
    "Java",
    "WordPress",
    "Figma",
  ],
  favorites: [],
};

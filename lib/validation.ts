import { z } from "zod";
export const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((x) => x.toLowerCase()),
  password: z.string().min(12).max(128),
});
export const registration = credentials.extend({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(30),
  platform_id: z.string().trim().min(1).max(64),
});
export const verification = z.object({
  challenge_id: z.uuid(),
  code: z.string().regex(/^\d{6}$/),
});
export const profileInput = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().max(30),
});
export const projectInput = z.object({
  source_url: z
    .union([
      z.url().refine((value) => {
        if (!URL.canParse(value)) return false;
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          url.hostname === "github.com" &&
          !url.username &&
          !url.password
        );
      }, "Use an HTTPS GitHub repository URL."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((value) => value || null),
  title: z.string().min(2).max(160),
  summary: z.string().max(1000),
  category: z.string().min(1).max(60),
  technologies: z.array(z.string().max(60)).max(20),
  problem: z.string().max(10000),
  introduction: z.string().max(10000),
  requirements: z.string().max(10000),
  architecture: z.string().max(10000),
  file_path: z.string().max(500).nullable().optional(),
  image_paths: z.array(z.string().max(500)).max(10).optional(),
  published: z.boolean(),
});
export const materialInput = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000),
  technology: z.string().max(60),
  format: z.enum(["PDF", "DOC", "DOCX", "PPT", "PPTX", "TXT", "ZIP"]),
  file_path: z.string().max(500).nullable().optional(),
  published: z.boolean(),
});
export const bannerInput = z.object({
  title: z.string().min(2).max(160),
  body: z.string().max(3000),
  html: z.string().max(20000).optional(),
  kind: z.enum(["announcement", "banner", "popup"]),
  published: z.boolean(),
  starts_at: z.iso.datetime().nullable().optional(),
  ends_at: z.iso.datetime().nullable().optional(),
});
export function filterProjects<
  T extends {
    title: string;
    summary: string;
    category: string;
    technologies: string[];
  },
>(projects: T[], query: string, category: string, technology: string) {
  const q = query.trim().toLowerCase();
  return projects.filter(
    (p) =>
      (category === "All projects" || p.category === category) &&
      (!technology || p.technologies.includes(technology)) &&
      `${p.title} ${p.summary} ${p.technologies.join(" ")}`
        .toLowerCase()
        .includes(q),
  );
}

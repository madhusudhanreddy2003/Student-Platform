export type Profile = {
  is_owner?: boolean;
  institute_id?: string;
  institute_name?: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  platform_id: string;
  role: "student" | "admin" | "owner";
  status: string;
  photo_path?: string | null;
};
export type Project = {
  source_url?: string | null;
  has_file?: boolean;
  id: string;
  title: string;
  summary: string;
  category: string;
  technologies: string[];
  problem: string;
  introduction: string;
  requirements: string;
  architecture: string;
  file_path?: string | null;
  image_paths?: string[];
  published: boolean;
  created_at?: string;
};
export type Material = {
  id: string;
  title: string;
  description: string;
  format: string;
  technology: string;
  file_path?: string | null;
  published: boolean;
};
export type Banner = {
  id: string;
  title: string;
  body: string;
  html?: string;
  kind: "announcement" | "banner" | "popup";
  published: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
};
export type Catalog = {
  projects: Project[];
  materials: Material[];
  banners: Banner[];
  categories: string[];
  technologies: string[];
  favorites: string[];
  profile: Profile;
};

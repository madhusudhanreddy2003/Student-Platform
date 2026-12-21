import Platform from "@/components/platform";
export default function Page() {
  return (
    <Platform
      demo={!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY}
    />
  );
}

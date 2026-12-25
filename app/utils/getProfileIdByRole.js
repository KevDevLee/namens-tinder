import { supabase } from "../../lib/supabaseClient";

export async function getProfileIdByRole(role) {
  if (!role) return null;

  const { data: auth } = await supabase.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return null;

  const { data: own, error: ownError } = await supabase
    .from("profiles")
    .select("couple_id")
    .eq("id", userId)
    .maybeSingle();

  if (ownError) {
    console.error("getProfileIdByRole own profile error:", ownError);
    return null;
  }

  if (!own?.couple_id) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("role", role)
    .eq("couple_id", own.couple_id)
    .neq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("getProfileIdByRole error:", error);
    return null;
  }

  return data?.id ?? null;
}

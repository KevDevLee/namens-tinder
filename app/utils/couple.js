import { supabase } from "../../lib/supabaseClient";

export async function createCoupleInvitation() {
  const { data, error } = await supabase.rpc("create_couple_invitation");
  if (error) throw error;
  return data;
}

export async function acceptCoupleInvitation(code) {
  if (!code) return null;
  const { data, error } = await supabase.rpc("accept_couple_invitation", {
    p_code: code,
  });
  if (error) throw error;
  return data;
}

export async function getCouplePartnerId() {
  const { data, error } = await supabase.rpc("get_couple_partner");
  if (error) {
    console.error("getCouplePartnerId error:", error);
    return null;
  }
  return data ?? null;
}

export async function getOwnCoupleId() {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("couple_id")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("getOwnCoupleId error:", error);
    return null;
  }
  return data?.couple_id ?? null;
}

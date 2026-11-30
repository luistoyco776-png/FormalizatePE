import { supabase } from "../config/supabaseClient.js";

const PROFILE_FIELDS = "id,email,nombre_mype,legal_figure,diagnostic_answers,business_profile";

export async function getProfile(userId) {
  const { data, error } = await supabase.from("profiles")
    .select(PROFILE_FIELDS)
    .eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateProfile(userId, changes) {
  const { data, error } = await supabase.from("profiles")
    .update(changes).eq("id", userId)
    .select(PROFILE_FIELDS).single();
  if (error) throw error;
  return data;
}

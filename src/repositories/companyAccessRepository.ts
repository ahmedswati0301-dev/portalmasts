import { getMyAccess } from "@/services/auth";
import { getSupabaseClient } from "@/lib/supabase";

export async function requireApprovedMember(resource = "Daily Tasks") {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error(`Sign in to access shared ${resource}.`);

  const access = await getMyAccess();
  if (access?.approvalStatus !== "approved" || !access.companyId) {
    throw new Error(`An approved company membership is required to access ${resource}.`);
  }

  return { companyId: access.companyId, userId: data.session.user.id };
}

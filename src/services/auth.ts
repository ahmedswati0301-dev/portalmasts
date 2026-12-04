import { getSupabaseClient } from "@/lib/supabase";
import { clearSessionCache } from "@/services/storage/session-cache";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "suspended";
export type CompanyRole = "admin" | "member";
export type AuthAccess = {
  approvalStatus: ApprovalStatus;
  role: CompanyRole | null;
  companyId: string | null;
};

export type CompanyUser = {
  id: string;
  email: string;
  display_name: string;
  approval_status: ApprovalStatus;
  role: CompanyRole | null;
  created_at: string;
};

export function canAccessApplication(access: AuthAccess | null): boolean {
  return (
    access?.approvalStatus === "approved" &&
    access.companyId !== null &&
    (access.role === "admin" || access.role === "member")
  );
}

export async function getMyAccess(): Promise<AuthAccess | null> {
  const { data, error } = await getSupabaseClient().rpc("get_my_access");
  if (error) throw new Error(error.message);
  const result = data[0];
  if (!result) return null;
  return {
    approvalStatus: result.approval_status,
    role: result.member_role,
    companyId: result.company_id,
  };
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { display_name: displayName.trim() },
      emailRedirectTo: `${window.location.origin}/login`,
    },
  });
  if (error) throw error;
  return data.session !== null;
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/login` },
  });
  if (error) throw error;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/login?reset=1`,
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  await clearSessionCache();
  const { error } = await getSupabaseClient().auth.signOut();
  if (error) throw error;
}

export async function listCompanyUsers(): Promise<CompanyUser[]> {
  const { data, error } = await getSupabaseClient().rpc("get_company_users");
  if (error) throw error;
  return data;
}

export async function manageCompanyUser(
  userId: string,
  action: "approve" | "reject" | "suspend" | "reactivate" | "set_role",
  role?: CompanyRole,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("admin_manage_user", {
    p_user_id: userId,
    p_action: action,
    p_role: role ?? null,
  });
  if (error) throw error;
}

import {
  assertInvoiceDatabaseOperationsEnabled,
  getSupabaseClient,
} from "@/lib/supabase";
import { isDocumentNumberForDate } from "@/services/document-numbering";
import type { DocType } from "@/types";
import type { Database } from "@/types/database";

type ReserveDocumentNumberArgs =
  Database["public"]["Functions"]["reserve_document_number"]["Args"];

export async function reserveDocumentNumber(
  args: ReserveDocumentNumberArgs & { p_doc_type: DocType },
): Promise<string> {
  assertInvoiceDatabaseOperationsEnabled();
  const client = getSupabaseClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    throw new Error("Sign in to reserve a company-wide document number.");
  }

  const { data, error } = await client.rpc("reserve_document_number", args);
  if (error) throw error;
  if (!data) throw new Error("Supabase did not return a reserved document number.");
  if (!isDocumentNumberForDate(args.p_doc_type, args.p_document_date, data)) {
    throw new Error(
      "Supabase returned an outdated document number. Apply the five-digit numbering migration before saving.",
    );
  }
  return data;
}

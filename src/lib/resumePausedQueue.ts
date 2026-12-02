import { supabase } from "@/integrations/supabase/client";

/**
 * Resumes a paused queue via the `resume_paused_queue` SECURITY DEFINER RPC
 * so customers scanning a queue QR code can reactivate a paused queue even
 * when direct table updates are blocked by RLS. Closed queues are never
 * reactivated.
 */
export async function resumePausedQueue(queueId: string): Promise<boolean> {
  if (!queueId) return false;

  const { data, error } = await (supabase as any).rpc("resume_paused_queue", {
    p_queue_id: queueId,
  });

  if (!error) {
    return data === "active";
  }

  // Fallback for environments where the RPC migration has not been applied yet.
  const { error: updateError } = await supabase
    .from("queues")
    .update({ status: "active", updated_at: new Date().toISOString() })
    .eq("id", queueId)
    .eq("status", "paused");

  return !updateError;
}

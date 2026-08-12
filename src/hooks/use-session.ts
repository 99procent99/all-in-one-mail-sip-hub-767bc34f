import { useQuery } from "@tanstack/react-query";
import { fetchSession } from "@/lib/api.functions";
import type { SessionUser } from "@/lib/permissions";

export type SessionState = { user: SessionUser | null; setupRequired: boolean };

export function useSession() {
  return useQuery<SessionState>({
    queryKey: ["session"],
    queryFn: () => fetchSession() as Promise<SessionState>,
    staleTime: 30_000,
  });
}
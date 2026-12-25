import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import { api } from "../api/client";
import type { User } from "../api/types";

interface Session {
  user: User | null;
  signIn: (email: string, password: string) => Promise<User>;
  /** Fails unless the server allows five clicks to open admin without a password. */
  openAdmin: () => Promise<User>;
  register: (details: Record<string, string>) => Promise<User>;
  signOut: () => Promise<void>;
  updateProfile: (changes: Partial<User>) => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);
const ME = ["me"];

export function SessionProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({
    queryKey: ME,
    queryFn: () => api<{ user: User | null }>("auth/me/"),
    staleTime: 5 * 60_000,
  });

  const enter = useCallback(
    async (path: string, body: unknown) => {
      const data = await api<{ user: User }>(path, { method: "POST", body });
      // Drop anything fetched as a guest or a previous user.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      client.setQueryData(ME, data);
      return data.user;
    },
    [client],
  );

  const user = me.data?.user ?? null;
  const value = useMemo<Session>(
    () => ({
      user,
      signIn: (email, password) => enter("auth/login/", { email, password }),
      openAdmin: () => enter("auth/five-clicks/", undefined),
      register: (details) => enter("auth/register/", details),
      signOut: async () => {
        await api("auth/logout/", { method: "POST" });
        client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
        client.setQueryData(ME, { user: null });
      },
      updateProfile: async (changes) => {
        client.setQueryData(ME, await api("auth/me/", { method: "PATCH", body: changes }));
      },
    }),
    [user, enter, client],
  );

  if (me.isPending) return fallback;
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}

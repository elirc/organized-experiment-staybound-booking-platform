"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: () => apiFetch<{ data: { id: string; name: string; email: string; role: string } }>("/api/session"),
  });
}

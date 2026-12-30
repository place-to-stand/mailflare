import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth/client";
import type { DomainListResponse } from "./types";

/** The domains with their saved check results; shared by the list and each domain's page. */
export function useDomainList() {
	return useQuery({
		queryKey: ["domains"],
		queryFn: async () => (await (await authFetch("/api/domains?includeDns=true")).json()) as DomainListResponse,
	});
}

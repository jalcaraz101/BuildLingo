import { keepPreviousData, QueryClient, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ApiError, api, withQuery } from "./client";
import type { Meta, Page, PracticeContent, Site, Term, VocabularyTerm } from "./types";

const HOUR = 60 * 60 * 1000;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Client errors will not fix themselves; retry only network and server failures.
        retry: (count, error) =>
          count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  });
}

export const useMeta = () =>
  useQuery({ queryKey: ["meta"], queryFn: () => api<Meta>("content/meta/"), staleTime: HOUR });

export const useSite = () =>
  useQuery({ queryKey: ["site"], queryFn: () => api<Site>("site/"), staleTime: 5 * 60_000 });

export const usePracticeContent = () =>
  useQuery({ queryKey: ["practice"], queryFn: () => api<PracticeContent>("content/practice/"), staleTime: HOUR });

export interface Vocabulary {
  terms: VocabularyTerm[];
  byId: Map<number, VocabularyTerm>;
}

export function useVocabulary(language: string) {
  const query = useQuery({
    queryKey: ["vocabulary", language],
    queryFn: () => api<VocabularyTerm[]>(withQuery("content/vocabulary/", { lang: language })),
    staleTime: HOUR,
  });
  const data = useMemo<Vocabulary | undefined>(
    () => query.data && { terms: query.data, byId: new Map(query.data.map((term) => [term.id, term])) },
    [query.data],
  );
  return { data, error: query.error, refetch: query.refetch };
}

export interface TermFilters {
  q: string;
  trade: string;
  type: string;
  lang: string;
  page: number;
  ids?: string;
}

export const useTerms = (filters: TermFilters) =>
  useQuery({
    queryKey: ["terms", filters],
    queryFn: ({ signal }) =>
      api<Page<Term>>(
        withQuery("content/terms/", { ...filters, trade: filters.trade || undefined, page_size: 8 }),
        { signal },
      ),
    placeholderData: keepPreviousData,
  });

/** A paginated list that keeps the previous page visible while the next one loads. */
export const usePage = <T,>(path: string, query: Record<string, string | number | undefined> = {}) =>
  useQuery({
    queryKey: [path, query],
    queryFn: () => api<Page<T>>(withQuery(path, query)),
    placeholderData: keepPreviousData,
  });

export const useResource = <T,>(path: string) =>
  useQuery({ queryKey: [path], queryFn: () => api<T>(path) });

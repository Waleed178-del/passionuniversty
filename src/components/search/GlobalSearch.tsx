import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  ClipboardList,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { globalSearch } from "@/lib/search.functions";
import type { SearchResult, SearchResultType } from "@/lib/search.server";

const RECENTS_KEY = "piu.search.recent";
const MAX_RECENTS = 5;

const ICONS: Record<SearchResultType, LucideIcon> = {
  student: Users,
  course: BookOpen,
  program: GraduationCap,
  request: ClipboardList,
  exam: Layers,
  cms_page: FileText,
};

const GROUP_ORDER: SearchResultType[] = [
  "student",
  "course",
  "program",
  "request",
  "exam",
  "cms_page",
];

function readRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Debounced value so each keystroke doesn't fire a round-trip. */
function useDebounced<T>(value: T, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/**
 * App-wide Cmd/Ctrl+K search. Results are produced server-side under the
 * caller's own permissions, so a student can never enumerate the directory.
 */
export function GlobalSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hasAnyRole } = useAuth();
  const search = useServerFn(globalSearch);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const debounced = useDebounced(query);

  useEffect(() => {
    setRecents(readRecents());
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ["global-search", debounced],
    enabled: open && debounced.trim().length >= 2,
    staleTime: 30_000,
    queryFn: () => search({ data: { q: debounced.trim() } }),
  });

  const grouped = useMemo(() => {
    const map = new Map<SearchResultType, SearchResult[]>();
    for (const r of data?.results ?? []) {
      const list = map.get(r.type) ?? [];
      list.push(r);
      map.set(r.type, list);
    }
    return GROUP_ORDER.filter((type) => map.has(type)).map(
      (type) => [type, map.get(type)!] as const,
    );
  }, [data]);

  const quickActions = useMemo(() => {
    const actions: { label: string; to: string }[] = [
      { label: t("search.actions.newRequest"), to: "/requests" },
      { label: t("search.actions.calendar"), to: "/calendar" },
      { label: t("search.actions.assistant"), to: "/assistant" },
    ];
    if (hasAnyRole(["super_admin", "staff", "registrar"]))
      actions.push({ label: t("search.actions.newCourse"), to: "/courses" });
    if (hasAnyRole(["student"]))
      actions.push({ label: t("search.actions.documents"), to: "/documents" });
    return actions;
  }, [hasAnyRole, t]);

  function remember(term: string) {
    const next = [term, ...recents.filter((r) => r !== term)].slice(0, MAX_RECENTS);
    setRecents(next);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — recents are best effort */
    }
  }

  function go(to: string, term?: string) {
    if (term) remember(term);
    setOpen(false);
    setQuery("");
    void navigate({ to, replace: false });
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hidden gap-2 text-muted-foreground md:inline-flex"
        onClick={() => setOpen(true)}
      >
        <Search className="h-3.5 w-3.5" />
        <span className="text-xs">{t("search.placeholder")}</span>
        <kbd className="rounded border border-border px-1 text-[10px]">⌘K</kbd>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label={t("search.open")}
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">{t("search.open")}</DialogTitle>
          {/* Server-ranked results: cmdk must not re-filter them away. */}
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={t("search.placeholder")}
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              <CommandEmpty>
                {isFetching
                  ? t("common.loading")
                  : query.trim().length < 2
                    ? t("search.typeMore")
                    : t("search.noResults")}
              </CommandEmpty>

              {query.trim().length < 2 && recents.length > 0 ? (
                <CommandGroup heading={t("search.recent")}>
                  {recents.map((r) => (
                    <CommandItem key={r} value={`recent-${r}`} onSelect={() => setQuery(r)}>
                      <Search className="me-2 h-4 w-4 text-muted-foreground" />
                      {r}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {grouped.map(([type, items]) => {
                const Icon = ICONS[type];
                return (
                  <CommandGroup key={type} heading={t(`search.groups.${type}`)}>
                    {items.map((item) => (
                      <CommandItem
                        key={`${type}-${item.id}`}
                        value={`${type}-${item.id}-${item.title}`}
                        onSelect={() => go(item.url, query.trim())}
                      >
                        <Icon className="me-2 h-4 w-4 text-muted-foreground" />
                        <span className="flex-1 truncate">{item.title}</span>
                        {item.subtitle ? (
                          <span className="ms-2 truncate text-xs text-muted-foreground">
                            {item.subtitle}
                          </span>
                        ) : null}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })}

              <CommandSeparator />
              <CommandGroup heading={t("search.groups.actions")}>
                {quickActions.map((a) => (
                  <CommandItem key={a.to} value={`action-${a.label}`} onSelect={() => go(a.to)}>
                    <Plus className="me-2 h-4 w-4 text-muted-foreground" />
                    {a.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}

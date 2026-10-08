import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { buildSearchIndex, filterSearchIndex, type SearchEntry } from "@/lib/site-search";

export function SiteSearchButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("publicSearch.open")}
        className={
          compact
            ? "rounded-lg p-2 text-ink hover:bg-brand/5 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            : "rounded-lg p-2 text-ink/80 hover:bg-brand/5 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        }
      >
        <Search className="h-4 w-4" />
      </button>
      <SiteSearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

const GROUP_LABEL_KEYS: Record<SearchEntry["group"], string> = {
  pages: "publicSearch.groups.pages",
  levels: "publicSearch.groups.levels",
  colleges: "publicSearch.groups.colleges",
  faqs: "publicSearch.groups.faqs",
};

export function SiteSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const index = useMemo(() => buildSearchIndex(t), [t, i18n.language]);
  const results = useMemo(() => filterSearchIndex(index, query).slice(0, 24), [index, query]);

  const groups = (["pages", "levels", "colleges", "faqs"] as const)
    .map((group) => ({ group, items: results.filter((r) => r.group === group) }))
    .filter((g) => g.items.length > 0);

  function go(entry: SearchEntry) {
    onOpenChange(false);
    setQuery("");
    navigate({ to: entry.to, hash: entry.hash, search: (entry.search ?? {}) as never });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0">
        <DialogTitle className="sr-only">{t("publicSearch.open")}</DialogTitle>
        <DialogDescription className="sr-only">{t("publicSearch.placeholder")}</DialogDescription>
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t("publicSearch.placeholder")}
          />
          <CommandList>
            <p className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
              {t("publicSearch.scope", {
                defaultValue:
                  "Searches public pages, programs, colleges and FAQs — not student records or dashboards.",
              })}
            </p>
            <CommandEmpty>{t("publicSearch.empty")}</CommandEmpty>
            {groups.map(({ group, items }) => (
              <CommandGroup key={group} heading={t(GROUP_LABEL_KEYS[group])}>
                {items.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={`${entry.id} ${entry.title} ${entry.subtitle ?? ""}`}
                    onSelect={() => go(entry)}
                  >
                    <span className="text-start">
                      <span className="block">{entry.title}</span>
                      {entry.subtitle && (
                        <span className="block text-xs text-muted-foreground">
                          {entry.subtitle}
                        </span>
                      )}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

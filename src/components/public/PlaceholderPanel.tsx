import { FileText } from "lucide-react";

export function PlaceholderPanel({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl bg-surface p-8 ring-1 ring-black/5 md:p-12">
      <div className="flex items-start gap-4">
        <FileText className="mt-1 h-6 w-6 shrink-0 text-brand" />
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink">{body}</p>
        </div>
      </div>
    </div>
  );
}

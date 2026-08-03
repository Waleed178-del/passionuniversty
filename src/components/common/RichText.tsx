import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import { richTextSchema, sanitizeRichText } from "@/lib/sanitize";
import { cn } from "@/lib/utils";

interface Props {
  value: string | null | undefined;
  className?: string;
}

/**
 * The only rich-text renderer in the app. Markdown is rendered with the shared
 * sanitization schema and `rehype-raw` deliberately absent, so raw HTML can
 * never execute regardless of what is stored in the database.
 */
export function RichText({ value, className }: Props) {
  const safe = sanitizeRichText(value);
  if (!safe) return null;
  return (
    <div
      className={cn(
        "prose-sm max-w-none space-y-3 text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:ps-5 [&_ul]:list-disc [&_ul]:ps-5",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, richTextSchema]]}
        components={{
          a: ({ node: _node, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer nofollow" />
          ),
        }}
      >
        {safe}
      </ReactMarkdown>
    </div>
  );
}

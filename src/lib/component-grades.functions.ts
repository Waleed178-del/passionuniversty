import { createServerFn } from "@tanstack/react-start";
import { requireBoundSession } from "@/lib/session-binding.functions";
import { ComponentMarksInput } from "./component-grades";

export const saveComponentMarksFn = createServerFn({ method: "POST" })
  .middleware([requireBoundSession])
  .inputValidator((input: unknown) => ComponentMarksInput.parse(input))
  .handler(async ({ data, context }) => {
    const { saveComponentMarks } = await import("./component-grades.server");
    return saveComponentMarks({ supabase: context.supabase, userId: context.userId }, data);
  });

#!/usr/bin/env bash
# CI gate: the admissions workflow server module must stay free of nullability
# errors under strict null checks. Any TS error pointing at it blocks the merge.
set -uo pipefail

OUT=$(bunx tsc --noEmit --strict --strictNullChecks 2>&1)
STATUS=$?

echo "$OUT"

if echo "$OUT" | grep -q "src/lib/admissions-workflow.server.ts"; then
  echo "::error::Nullability/type errors reintroduced in src/lib/admissions-workflow.server.ts"
  exit 1
fi

exit $STATUS

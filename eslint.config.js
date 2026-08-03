import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Existing Supabase row shapes rely on `any` in several routes; keep this
      // visible as a warning so CI lint stays green while the debt is paid down.
      "@typescript-eslint/no-explicit-any": "warn",

      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "warn",
        {
          // Writes should go through auditedMutation/useAuditedMutation so every
          // change to user-facing data lands in audit_log.
          selector:
            "CallExpression > MemberExpression[property.name=/^(insert|upsert|delete)$/] > CallExpression > MemberExpression[property.name='from'][object.name='supabase']",
          message:
            "Route Supabase writes through auditedMutation/useAuditedMutation (src/lib/audited-mutation.ts) so they are recorded in audit_log.",
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  eslintPluginPrettier,
);

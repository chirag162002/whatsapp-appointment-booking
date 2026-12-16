import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "node_modules/**", "src/lib/db/types.ts", "next-env.d.ts"] },
  ...nextVitals,
  ...nextTypescript,
  {
    // The secret key bypasses row-level security: only these places may use it.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/db/admin.ts", "src/features/staff/**", "src/app/api/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "@/lib/db/admin", message: "Secret-key client: see CLAUDE.md." }] },
      ],
    },
  },
];

export default config;

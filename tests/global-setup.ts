import { execSync } from "node:child_process";
import { config } from "dotenv";

/** Brings the test database to the current schema once per run. */
export default function setup() {
  const url = config({ quiet: true }).parsed?.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST missing in .env");
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
}

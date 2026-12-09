// Hook Stop : lance `npm run check` si le projet existe. Exit 2 = renvoie l'échec à Claude.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const pkgPath = `${root}/package.json`;
if (!existsSync(pkgPath)) process.exit(0);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
if (!pkg.scripts?.check) process.exit(0);

// Évite les boucles : si Claude est déjà relancé par ce hook, on ne bloque plus.
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
if (input.stop_hook_active) process.exit(0);

const r = spawnSync("npm", ["run", "check", "--silent"], { cwd: root, shell: true, encoding: "utf8" });
if (r.status !== 0) {
  process.stderr.write(`npm run check a échoué :\n${(r.stdout + r.stderr).slice(-4000)}`);
  process.exit(2);
}

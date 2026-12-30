// Puts the figures of the site in public/data before a build. They are too large for git, so they come from a release of this
// repository: data.json names it and has the checksum. A data.tar.gz next to this file goes first.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const at = (name) => new URL(name, import.meta.url).pathname;
let file = at("data.tar.gz");
if (!existsSync(file)) {
  const { url, sha256 } = JSON.parse(readFileSync(at("data.json"), "utf8"));
  let bytes;
  for (let attempt = 1; !bytes; attempt++) {
    try {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      bytes = Buffer.from(await answer.arrayBuffer());
    } catch (e) {
      if (attempt === 5) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
  const found = createHash("sha256").update(bytes).digest("hex");
  if (found !== sha256) throw new Error(`${url} has checksum ${found}, data.json says ${sha256}`);
  file = at("downloaded.tar.gz");
  writeFileSync(file, bytes);
}
rmSync(at("public/data"), { recursive: true, force: true });
execFileSync("tar", ["-xzf", file, "-C", at("public")]);
rmSync(at("downloaded.tar.gz"), { force: true });

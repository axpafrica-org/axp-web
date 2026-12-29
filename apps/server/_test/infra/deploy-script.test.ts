// deploy/server/deploy.sh and deploy/server-dev/deploy.sh: which registry the
// images come from, and skipping the pull when they are already here.
//
// Runs the real scripts in a temporary folder, with stand-ins for docker, curl
// and sleep on the PATH. The docker one writes down every call. Needs bash.

import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SHA = "a".repeat(40);
const PREV = "b".repeat(40);
const OLD = "c".repeat(40);
const TOKEN = "ghs_not_a_real_token";
const GHCR = "ghcr.io/axpafrica-org";
const PRIVATE = "127.0.0.1:5000";

const deployDir = fileURLToPath(new URL("../../../../deploy/", import.meta.url));

// images.txt is the local engine: one image per line. calls.log gets
// "<IMAGE_REGISTRY>|<IMAGE_TAG>|<arguments>" for each call.
const DOCKER = `#!/bin/bash
echo "\${IMAGE_REGISTRY:-}|\${IMAGE_TAG:-}|$*" >> "$FAKE/calls.log"
case "$1 \${2:-}" in
  "image inspect")
    shift 2
    for image in "$@"; do grep -qxF "$image" "$FAKE/images.txt" || exit 1; done ;;
  "login "*) cat > "$FAKE/login-token" ;;
  "images "*) cat "$FAKE/images.txt" ;;
  "compose pull") [[ ! -e "$FAKE/pull-fails" ]] ;;
esac
`;
// Both containers answer with the commit in live.txt.
const CURL = `#!/bin/bash
live=$(cat "$FAKE/live.txt")
case "$*" in
  */api/health) echo "{\\"ok\\":true,\\"commit\\":\\"$live\\"}" ;;
  */version.txt) echo "$live" ;;
esac
`;

const targets = [
  { name: "production", folder: "server", appDir: "/opt/axp-web-api", tag: "", repos: ["axp-web-api"] },
  {
    name: "dev",
    folder: "server-dev",
    appDir: "/opt/axp-web-dev",
    tag: "dev-",
    repos: ["axp-web-api", "axp-web-site"]
  }
];

describe.each(targets)("deploy.sh ($name)", ({ folder, appDir, tag, repos }) => {
  let root: string;
  let app: string;
  const services = repos.map((repo) => repo.replace("axp-web-", "")).join(" ");
  const images = (registry: string, sha: string) => repos.map((repo) => `${registry}/${repo}:${tag}${sha}`);

  const executable = (path: string, content: string) => {
    writeFileSync(path, content);
    chmodSync(path, 0o755);
  };
  const setImages = (list: string[]) => writeFileSync(join(root, "images.txt"), list.map((i) => `${i}\n`).join(""));

  function deploy(env: string, { token = "", args = ["deploy", SHA] } = {}) {
    writeFileSync(join(app, ".env"), env);
    const result = spawnSync("bash", [join(app, "deploy.sh"), ...args], {
      input: token,
      encoding: "utf8",
      env: { PATH: `${join(root, "bin")}${delimiter}${process.env.PATH}`, FAKE: root }
    });
    const log = join(root, "calls.log");
    const calls = (existsSync(log) ? readFileSync(log, "utf8") : "")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [registry, imageTag, ...command] = line.split("|");
        return { registry, imageTag, command: command.join("|") };
      });
    return {
      status: result.status,
      output: result.stdout + result.stderr,
      calls,
      call: (start: string) => calls.find(({ command }) => command.startsWith(start))
    };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "deploy-sh-"));
    app = join(root, "app");
    mkdirSync(join(app, "state"), { recursive: true });
    mkdirSync(join(root, "bin"));

    const script = readFileSync(join(deployDir, folder, "deploy.sh"), "utf8");
    expect(script).toContain(`\nAPP_DIR=${appDir}\n`);
    executable(join(app, "deploy.sh"), script.replace(`\nAPP_DIR=${appDir}\n`, `\nAPP_DIR='${app}'\n`));

    executable(join(root, "bin", "docker"), DOCKER);
    executable(join(root, "bin", "curl"), CURL);
    executable(join(root, "bin", "sleep"), "#!/bin/bash\n");
    // Not on every developer's machine (macOS).
    executable(join(root, "bin", "flock"), "#!/bin/bash\n");
    executable(join(root, "bin", "timeout"), '#!/bin/bash\nshift\nexec "$@"\n');

    setImages([]);
    writeFileSync(join(root, "live.txt"), SHA);
    writeFileSync(join(app, "state", "current"), `${PREV}\n`);
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("uses ghcr.io without IMAGE_REGISTRY, and logs in there with the token", () => {
    const run = deploy("RESEND_FROM=x\n", { token: TOKEN });

    expect(run.status, run.output).toBe(0);
    expect(run.call("login")?.command).toBe("login ghcr.io -u x-access-token --password-stdin");
    expect(readFileSync(join(root, "login-token"), "utf8")).toBe(TOKEN);
    expect(run.call("compose pull")).toEqual({
      registry: GHCR,
      imageTag: SHA,
      command: `compose pull --quiet ${services}`
    });
    expect(run.call("compose up")).toEqual({ registry: GHCR, imageTag: SHA, command: `compose up -d ${services}` });
    expect(run.output).not.toContain("using local images");
    expect(run.output).not.toContain(TOKEN);
    expect(readFileSync(join(app, "state", "current"), "utf8")).toBe(`${SHA}\n`);
  });

  it("treats an empty IMAGE_REGISTRY as ghcr.io, and pulls without a token", () => {
    const run = deploy("IMAGE_REGISTRY=\n");

    expect(run.status, run.output).toBe(0);
    expect(run.call("login")).toBeUndefined();
    expect(run.call("compose pull")?.registry).toBe(GHCR);
  });

  it("uses the registry in IMAGE_REGISTRY, and never gives it the token", () => {
    const run = deploy(`IMAGE_REGISTRY=${PRIVATE}\n`, { token: TOKEN });

    expect(run.status, run.output).toBe(0);
    expect(run.call("login")).toBeUndefined();
    expect(run.call("compose pull")?.registry).toBe(PRIVATE);
    expect(run.call("compose up")?.registry).toBe(PRIVATE);
    expect(run.output).not.toContain(TOKEN);
  });

  it("does not log in to a host that only starts like ghcr.io", () => {
    const run = deploy("IMAGE_REGISTRY=ghcr.io.example.com/axpafrica-org\n", { token: TOKEN });

    expect(run.status, run.output).toBe(0);
    expect(run.call("login")).toBeUndefined();
  });

  it.each([
    ["double quotes", `IMAGE_REGISTRY="${PRIVATE}"`],
    ["single quotes", `IMAGE_REGISTRY='${PRIVATE}'`],
    ["a comment after it", `IMAGE_REGISTRY=${PRIVATE} # DO Spaces`],
    ["a Windows line ending", `IMAGE_REGISTRY=${PRIVATE}\r`],
    ["an earlier line", `IMAGE_REGISTRY=${GHCR}\nIMAGE_REGISTRY=${PRIVATE}`],
    ["a commented-out line after it", `IMAGE_REGISTRY=${PRIVATE}\n# IMAGE_REGISTRY=${GHCR}`]
  ])("reads IMAGE_REGISTRY with %s", (_case, env) => {
    expect(deploy(`${env}\n`).call("compose up")?.registry).toBe(PRIVATE);
  });

  it.each(["http://127.0.0.1:5000", "127.0.0.1:5000/", "$(id)"])("refuses IMAGE_REGISTRY=%s", (value) => {
    const run = deploy(`IMAGE_REGISTRY=${value}\n`);

    expect(run.status).toBe(1);
    expect(run.output).toContain("REFUSED: IMAGE_REGISTRY");
    expect(run.calls).toEqual([]);
  });

  it.each([GHCR, PRIVATE])("skips the pull when every image is here (%s)", (registry) => {
    setImages(images(registry, SHA));
    const run = deploy(`IMAGE_REGISTRY=${registry}\n`);

    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain("using local images");
    expect(run.call("compose pull")).toBeUndefined();
    expect(run.call("compose up")).toEqual({ registry, imageTag: SHA, command: `compose up -d ${services}` });
  });

  it.each([
    ["one image is missing", () => images(PRIVATE, SHA).slice(1)],
    ["they are another registry's", () => images(GHCR, SHA)],
    ["they are another commit's", () => images(PRIVATE, PREV)]
  ])("pulls when %s", (_case, local) => {
    setImages(local());
    const run = deploy(`IMAGE_REGISTRY=${PRIVATE}\n`);

    expect(run.output).not.toContain("using local images");
    expect(run.call("compose pull")).toBeDefined();
  });

  it("changes nothing when the pull fails", () => {
    writeFileSync(join(root, "pull-fails"), "");
    const run = deploy(`IMAGE_REGISTRY=${PRIVATE}\n`);

    expect(run.status).not.toBe(0);
    expect(run.call("compose up")).toBeUndefined();
    expect(readFileSync(join(app, "state", "current"), "utf8")).toBe(`${PREV}\n`);
  });

  it("rolls back to the previous commit from the same registry", () => {
    writeFileSync(join(root, "live.txt"), PREV);
    const run = deploy(`IMAGE_REGISTRY=${PRIVATE}\n`);

    expect(run.status).toBe(1);
    expect(run.output).toContain(`rolling back to ${PREV}`);
    expect(run.calls.at(-1)).toEqual({ registry: PRIVATE, imageTag: PREV, command: `compose up -d ${services}` });
    expect(readFileSync(join(app, "state", "current"), "utf8")).toBe(`${PREV}\n`);
  });

  it("keeps the images to roll back to, and removes older ones of this registry only", () => {
    setImages([SHA, PREV, OLD].flatMap((sha) => [...images(PRIVATE, sha), ...images(GHCR, sha)]));
    const run = deploy(`IMAGE_REGISTRY=${PRIVATE}\n`);

    expect(run.status, run.output).toBe(0);
    expect(run.call("rmi")?.command).toBe(`rmi ${images(PRIVATE, OLD).join(" ")}`);
  });

  it("still refuses the Postgres container without its network", () => {
    const url = "LEADS_DB_URL=postgres://u:p@axp-backoffice-postgres:5432/axp_leads\n";
    const refused = deploy(url);

    expect(refused.status).toBe(1);
    expect(refused.output).toContain("REFUSED: .env uses axp-backoffice-postgres");
    expect(refused.calls).toEqual([]);
    expect(deploy(`COMPOSE_FILE=compose.yml:compose.db-network.yml\n${url}`).status).toBe(0);
  });

  it("has the same default registry in compose.yml", () => {
    const compose = readFileSync(join(deployDir, folder, "compose.yml"), "utf8");
    const used = [...compose.matchAll(/^ +image: (.+)$/gm)].map((match) => match[1]);

    expect(used).toEqual(
      repos.map((repo) => `\${IMAGE_REGISTRY:-${GHCR}}/${repo}:${tag}\${IMAGE_TAG:?set IMAGE_TAG}`)
    );
  });
});

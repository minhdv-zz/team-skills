/**
 * Contribute from a GitHub link: find the skills and Blender addons in a public repository, and download the chosen one
 * into a temporary folder so that it goes through exactly the same check and Pull Request as a local folder.
 *
 * Files are listed with the Git Trees API and read one by one from raw.githubusercontent.com at a fixed commit, so there
 * is nothing to unzip, and symbolic links (which could point at files of this machine) are never created.
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { LocalItem } from "./agent";
import { currentSession, frontMatter, hashDir, MAX_FILES, MAX_TOTAL, NAME_RE, pool } from "./contribute";
import { teamNames } from "./handlers";
import { toSlash } from "./platform";
import { gitSession } from "./review";
import { contentFiles, contentHash, sharedSkills } from "./versions";

/** Most items shown for one link; a bigger repository needs a link to a folder. */
const MAX_ITEMS = 100;
/** Most Python packages opened to look for bl_info. */
const MAX_PACKAGES = 60;
const KEEP_MS = 60 * 60_000;

interface TreeEntry {
  path: string;
  mode: string;
  type: string;
  sha: string;
  size?: number;
}

interface Source {
  item: LocalItem;
  /** Time of the scan it belongs to. */
  at: number;
  /** raw.githubusercontent.com address of the repository at the commit that was listed. */
  raw: string;
  /** Files to download: path in the repository, and path inside the item's folder. */
  files: { path: string; rel: string; size: number }[];
  ready?: Promise<void>;
}

/** Items of recent scans, by the temporary folder they are (or will be) downloaded to. */
const sources = new Map<string, Source>();

export interface Link {
  owner: string;
  repo: string;
  /** What follows /tree/ or /blob/: a branch name (which may contain slashes) and then a path. Empty = whole repository. */
  rest: string[];
  /** The link points at a file, not at a folder. */
  file: boolean;
}

export function parseLink(input: string): Link {
  const bad = new Error("Link không đúng. Dán link GitHub dạng https://github.com/ten/repo (hoặc link tới thư mục skill trong repo).");
  const s = input
    .trim()
    .replace(/^(?:git\+)?(?:ssh:\/\/)?git@github\.com[:/]/i, "https://github.com/")
    .replace(/^git\+/i, "")
    .replace(/^(?=(?:www\.)?github\.com\/)/i, "https://");
  let url: URL;
  let seg: string[];
  try {
    url = new URL(s);
    seg = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    throw bad;
  }
  const host = url.hostname.toLowerCase();
  if (host === "raw.githubusercontent.com") seg.splice(2, 0, "raw");
  else if (host !== "github.com" && host !== "www.github.com") throw new Error("Hiện chỉ nhận link GitHub (github.com).");
  const owner = seg[0] ?? "";
  const repo = (seg[1] ?? "").replace(/\.git$/i, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo) || /^\.+$/.test(repo)) throw bad;
  const kind = seg[2];
  let rest = kind === "tree" || kind === "blob" || kind === "raw" || kind === "commit" ? seg.slice(3) : [];
  if (rest[0] === "refs" && (rest[1] === "heads" || rest[1] === "tags")) rest = rest.slice(2);
  return { owner, repo, rest, file: kind === "blob" || kind === "raw" };
}

// The React Native typings used by this project hide AbortSignal.timeout, which Node has.
const timeout = (ms: number) => (AbortSignal as unknown as { timeout(ms: number): AbortSignal }).timeout(ms);

const get = (url: string, headers: Record<string, string> = {}) =>
  fetch(url, { headers: { "User-Agent": "team-skills-plugin", ...headers }, signal: timeout(60_000) });

/** Read the GitHub API without signing in; when this network has used up the anonymous quota, use a sign-in. */
async function apiGet(path: string, accept: string): Promise<Response> {
  const url = "https://api.github.com" + path;
  const r = await get(url, { Accept: accept });
  if (r.status !== 403 && r.status !== 429) return r;
  const s = currentSession() ?? (await gitSession(false).catch(() => null));
  const again = s ? await get(url, { Accept: accept, Authorization: "Bearer " + s.token }) : r;
  if (again.status === 403 || again.status === 429) throw new Error("GitHub đang giới hạn lượt đọc tạm thời. Thử lại sau vài chục phút.");
  return again;
}

/** The commit a link points at, and the folder inside it. */
async function resolveLink(l: Link): Promise<{ sha: string; sub: string }> {
  // "tree/a/b/c" can be branch "a" + folder "b/c" or branch "a/b" + folder "c": try the shortest first.
  for (let n = l.rest.length ? 1 : 0; n <= Math.min(l.rest.length, 6); n++) {
    const ref = n ? l.rest.slice(0, n).join("/") : "HEAD";
    const r = await apiGet(`/repos/${l.owner}/${l.repo}/commits/${encodeURIComponent(ref)}`, "application/vnd.github.sha");
    const text = (await r.text()).trim();
    if (r.status === 200 && /^[0-9a-f]{40,64}$/.test(text)) {
      const path = l.rest.slice(n);
      return { sha: text, sub: (l.file ? path.slice(0, -1) : path).join("/") };
    }
    if (r.status === 404) throw new Error(`Không thấy repo ${l.owner}/${l.repo}. Link sai, hoặc repo đang để riêng tư (chỉ nhận repo công khai).`);
    if (r.status === 409) throw new Error("Repo này đang trống.");
    if (r.status !== 422) throw new Error(`Không đọc được repo (HTTP ${r.status}).`);
  }
  throw new Error("Không thấy nhánh hoặc thư mục trong link này. Mở lại link trên trình duyệt để kiểm tra.");
}

const parent = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const inside = (p: string, dir: string) => dir === "" || p === dir || p.startsWith(dir + "/");
const isFile = (t: TreeEntry) => t.type === "blob" && t.mode !== "120000";
/** Same folders walk() leaves out. */
const ignored = (p: string) => p.split("/").some((s) => s === ".git" || s === "node_modules" || s === "__pycache__");
const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");
const cleanName = (s: string) => s.trim().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^[-_]+|-+$/g, "").slice(0, 64);

async function rawFile(raw: string, path: string): Promise<Buffer> {
  const r = await get(raw + encodePath(path));
  if (!r.ok) throw new Error(`Không tải được ${path} (HTTP ${r.status}). Repo phải để công khai.`);
  return Buffer.from(await r.arrayBuffer());
}

/** Remove downloads older than an hour, including those left by an earlier run of this program. */
function dropOld(): void {
  for (const [path, s] of sources) {
    if (Date.now() - s.at < KEEP_MS) continue;
    sources.delete(path);
  }
  try {
    for (const d of readdirSync(tmpdir())) {
      if (!/^team-git-[A-Za-z0-9]{6}$/.test(d)) continue;
      const dir = join(tmpdir(), d);
      if (Date.now() - statSync(dir).mtimeMs >= KEEP_MS) rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    /* only costs disk space */
  }
}

export interface GitScan {
  repo: string;
  /** Items found, which can be more than the ones returned. */
  total: number;
  items: LocalItem[];
  /** Some folders were not looked at. */
  partial: boolean;
}

export async function scanLink(input: string): Promise<GitScan> {
  dropOld();
  const link = parseLink(input);
  const { sha, sub } = await resolveLink(link);
  const full = `${link.owner}/${link.repo}`;
  const res = await apiGet(`/repos/${full}/git/trees/${sha}?recursive=1`, "application/vnd.github+json");
  if (!res.ok) throw new Error(`Không đọc được danh sách file của repo (HTTP ${res.status}).`);
  const listing = (await res.json()) as { tree: TreeEntry[]; truncated?: boolean };
  if (listing.truncated) throw new Error("Repo này quá lớn, GitHub không trả đủ danh sách file. Hãy tải skill về máy rồi đóng góp từ danh sách ở trên.");
  const tree = listing.tree.filter((t) => !ignored(t.path));
  if (sub && !tree.some((t) => t.path === sub)) throw new Error(`Không thấy thư mục ${sub} trong ${full}.`);
  const raw = `https://raw.githubusercontent.com/${full}/${sha}/`;

  const dirsWith = (file: string) => tree.filter((t) => isFile(t) && basename(t.path) === file).map((t) => parent(t.path));
  const allSkills = dirsWith("SKILL.md");
  let skills = allSkills.filter((d) => inside(d, sub));

  // An addon is a folder with a manifest, or a top-level Python package that declares bl_info.
  const manifests = dirsWith("blender_manifest.toml");
  const packages = new Set(dirsWith("__init__.py"));
  const addons = new Set(manifests.filter((d) => inside(d, sub)));
  const maybe = [...packages].filter((d) => inside(d, sub) && !addons.has(d) && (d === "" || !packages.has(parent(d))));
  await pool(maybe.slice(0, MAX_PACKAGES), 8, async (d) => {
    if (/\bbl_info\b/.test((await rawFile(raw, d ? d + "/__init__.py" : "__init__.py")).toString("utf8"))) addons.add(d);
  });
  const topAddons = [...addons].filter((d) => ![...addons].some((o) => o !== d && inside(d, o)));

  // A link to something inside a skill (its scripts folder, one of its files) means that skill.
  if (!skills.length && !topAddons.length) skills = allSkills.filter((d) => inside(sub, d)).sort((a, b) => b.length - a.length).slice(0, 1);

  // Many repositories keep the same skill twice (.claude/skills/x and plugins/x/skills/x): show identical folders once.
  const treeSha = new Map(tree.filter((t) => t.type === "tree").map((t) => [t.path, t.sha]));
  const seen = new Set<string>();
  const found = [...skills.sort().map((dir) => ({ kind: "skill" as const, dir })), ...topAddons.sort().map((dir) => ({ kind: "addon" as const, dir }))].filter((f) => {
    const key = f.kind + "|" + basename(f.dir) + "|" + (treeSha.get(f.dir) ?? f.dir);
    return !seen.has(key) && !!seen.add(key);
  });
  if (!found.length) {
    throw new Error(`Không thấy skill (file SKILL.md) hay addon Blender nào trong ${sub ? `thư mục ${sub} của ` : ""}${full}. Addon chỉ có một file .py chưa được hỗ trợ.`);
  }

  const team = await teamNames();
  const shown = found.slice(0, MAX_ITEMS);
  const items: LocalItem[] = new Array(shown.length);
  const base = mkdtempSync(join(tmpdir(), "team-git-"));
  const at = Date.now();
  await pool([...shown.keys()], 8, async (i) => {
    const { kind, dir } = shown[i];
    const fm = kind === "skill" ? (frontMatter((await rawFile(raw, dir ? dir + "/SKILL.md" : "SKILL.md")).toString("utf8")) ?? {}) : {};
    let name = basename(dir);
    if (!NAME_RE.test(name)) name = [fm.name ?? "", cleanName(name), cleanName(link.repo)].find((n) => NAME_RE.test(n)) ?? "skill-moi";
    if (kind === "addon") name = name.replace(/-/g, "_"); // Blender loads the folder as a Python module
    const path = join(base, String(i), name);
    const under = tree.filter((t) => t.type !== "tree" && inside(t.path, dir));
    const skipped = under.filter((t) => !isFile(t)).map((t) => t.path);
    const item: LocalItem = {
      kind,
      name,
      path: toSlash(path),
      description: (fm.description ?? "").slice(0, 200),
      author: fm.author ?? "",
      version: (fm.version ?? "").slice(0, 40),
      shared: kind === "skill" ? team.skills.has(name) : team.addons.has(name),
      source: dir || "(thư mục gốc của repo)",
      from: `https://github.com/${full}/tree/${sha}${dir ? "/" + encodePath(dir) : ""}`,
      owner: link.owner,
      notes: skipped.length ? [`Bỏ qua ${skipped.length} mục là liên kết tới nơi khác: ${skipped.slice(0, 3).join(", ")}${skipped.length > 3 ? ", ..." : ""}.`] : [],
    };
    sources.set(item.path, {
      item,
      at,
      raw,
      files: under.filter(isFile).map((t) => ({ path: t.path, rel: dir ? t.path.slice(dir.length + 1) : t.path, size: t.size ?? 0 })),
    });
    items[i] = item;
  });
  return { repo: full, total: found.length, items, partial: maybe.length > MAX_PACKAGES };
}

/** Names Windows cannot store (part of the team installs there), and the ones that would leave the folder. */
const badName = (p: string) => p === "" || /[<>:"|?*\\\x00-\x1f]|[. ]$/.test(p) || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p);

async function download(s: Source): Promise<void> {
  const total = s.files.reduce((n, f) => n + f.size, 0);
  if (s.files.length > MAX_FILES) throw new Error(`Thư mục này có ${s.files.length} file, vượt giới hạn ${MAX_FILES}.`);
  if (total > MAX_TOTAL) throw new Error(`Thư mục này nặng ${(total / 1e6).toFixed(1)} MB, vượt giới hạn ${MAX_TOTAL / 1024 / 1024} MB.`);
  const odd = s.files.find((f) => f.rel.split("/").some(badName));
  if (odd) throw new Error(`Tên file không dùng được trên Windows: ${odd.path}`);
  const lower = new Map<string, string>();
  for (const f of s.files) {
    const twin = lower.get(f.rel.toLowerCase());
    if (twin) throw new Error(`Hai file chỉ khác nhau chữ hoa/thường, Windows và macOS không chứa được cả hai: ${twin}, ${f.rel}`);
    lower.set(f.rel.toLowerCase(), f.rel);
  }
  const { item } = s;
  rmSync(item.path, { recursive: true, force: true });
  const lfs: string[] = [];
  await pool(s.files, 8, async (f) => {
    const data = await rawFile(s.raw, f.path);
    if (data.length < 300 && data.toString("latin1").startsWith("version https://git-lfs")) lfs.push(f.rel);
    const abs = join(item.path, f.rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, data);
  });
  if (lfs.length) throw new Error(`Repo này lưu file lớn bằng Git LFS nên không lấy được nội dung thật: ${lfs.slice(0, 3).join(", ")}. Hãy tải về máy rồi đóng góp từ danh sách ở trên.`);
  item.hash = hashDir(item.path);
}

/** An item of a recent scan, downloaded and compared with the shared list. Undefined when the path is not from a scan. */
export async function gitItem(path: string): Promise<LocalItem | undefined> {
  const s = sources.get(path);
  if (!s) return undefined;
  s.ready ??= download(s);
  try {
    await s.ready;
  } catch (e) {
    s.ready = undefined; // allow trying again
    throw e;
  }
  const { item } = s;
  if (item.kind === "skill" && item.shared) {
    const shared = await sharedSkills();
    const now = shared && Object.hasOwn(shared, item.name) ? shared[item.name] : undefined;
    // Never "ahead": there is no record of which shared copy this one started from, so the user is asked to compare.
    const hash = contentHash(contentFiles(item.path));
    item.state = !now ? undefined : hash === now.hash ? "same" : now.past.includes(hash) ? "behind" : "unknown";
  }
  return item;
}

/**
 * The contribution workflow, shared by the agent tools (when Paseo exposes them) and the local
 * /agent/* HTTP endpoints (used by the prompt the website generates, through curl).
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, isAbsolute, join, resolve } from "node:path";
import { addonRoots, teamAuthor, teamNames } from "./handlers";
import { gitSession } from "./review";
import { pathKey, toSlash } from "./platform";
import { contentFiles, diffFiles, recordSent, sharedSkills, stateOf, type SkillDiff, type SkillState } from "./versions";
import {
  NAME_RE,
  checkContribution,
  currentLogin,
  ensureSession,
  findAddonSource,
  findSkillSource,
  hashDir,
  listDirs,
  logout,
  pendingLogin,
  skillDirs,
  submitContribution,
  type Kind,
} from "./contribute";

export interface ContributeInput {
  kind: Kind;
  /** Folder name. Optional when `path` is given. */
  name?: string;
  /** Absolute path of the skill/addon folder, for projects that keep skills outside ~/.claude/skills. */
  path?: string;
  dry_run?: boolean;
  share_confirmed?: boolean;
  replace_existing?: boolean;
  /** The user saw that the shared copy may be newer, and still wants to replace it. */
  overwrite_confirmed?: boolean;
}

export interface Reply {
  text: string;
  isError: boolean;
}

const reply = (text: string, isError = false): Reply => ({ text, isError });

export interface LocalItem {
  kind: Kind;
  name: string;
  /** Absolute folder path (forward slashes). */
  path: string;
  description: string;
  author: string;
  /** Already in the shared team list. */
  shared: boolean;
  /** Shared skills only: how this copy compares with the shared one (missing when it cannot be told). */
  state?: SkillState;
  /** Skills only: `version:` from SKILL.md, "" when not declared. */
  version?: string;
  /** Skills only: content fingerprint. Different hash under the same name = a different version. */
  hash?: string;
  /** Skills only: the scanned folder it was found in, with the home folder written as ~. */
  source?: string;
  /** Skills only: last modified time (ms since epoch). */
  mtime?: number;
  /** Skills only: other folders holding an identical copy. */
  copies?: string[];
  /** Skills only: how many different versions of this name exist on the machine (shown when > 1). */
  variants?: number;
}

function skillInfo(dir: string): { description: string; author: string; version: string } {
  try {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, "SKILL.md"), "utf8"));
    const get = (k: string) => new RegExp("^" + k + "[ \t]*:[ \t]*(.*)$", "m").exec(m?.[1] ?? "")?.[1].trim().replace(/^['"]|['"]$/g, "") ?? "";
    return { description: get("description").slice(0, 200), author: get("author"), version: get("version").slice(0, 40) };
  } catch {
    return { description: "", author: "", version: "" };
  }
}

/** Every skill and Blender addon found on this machine, flagged when it is already in the team lists. */
export async function localItems(): Promise<LocalItem[]> {
  const [team, shared] = await Promise.all([teamNames(), sharedSkills()]);
  const out: LocalItem[] = [];
  const seen = new Set<string>();
  const home = toSlash(homedir());
  const byName = new Map<string, LocalItem[]>();
  const seenReal = new Set<string>();
  for (const root of skillDirs()) {
    for (const name of listDirs(root)) {
      const dir = join(root, name);
      if (!NAME_RE.test(name) || !existsSync(join(dir, "SKILL.md"))) continue;
      let real = dir;
      try {
        real = realpathSync(dir);
      } catch {
        /* keep the plain path */
      }
      if (seenReal.has(pathKey(real))) continue; // same real folder reached through a symlink: not a copy
      seenReal.add(pathKey(real));
      const hash = hashDir(dir);
      const list = byName.get(name) ?? [];
      const same = list.find((i) => i.hash === hash);
      const path = toSlash(dir);
      if (same) {
        (same.copies ??= []).push(path); // identical copy elsewhere: same version, show once
        continue;
      }
      let mtime = 0;
      try {
        mtime = statSync(join(dir, "SKILL.md")).mtimeMs;
      } catch {
        /* ignore */
      }
      const rootSlash = toSlash(root);
      const source = pathKey(rootSlash).startsWith(pathKey(home)) ? "~" + rootSlash.slice(home.length) : rootSlash;
      const item: LocalItem = { kind: "skill", name, path, ...skillInfo(dir), shared: team.skills.has(name), state: stateOf(dir, name, shared), hash, source, mtime };
      list.push(item);
      byName.set(name, list);
      out.push(item);
    }
  }
  for (const list of byName.values()) if (list.length > 1) for (const i of list) i.variants = list.length;
  for (const root of await addonRoots()) {
    for (const name of listDirs(root)) {
      const dir = join(root, name);
      if (!NAME_RE.test(name) || seen.has("addon:" + name)) continue;
      if (!existsSync(join(dir, "__init__.py")) && !existsSync(join(dir, "blender_manifest.toml"))) continue;
      seen.add("addon:" + name);
      out.push({ kind: "addon", name, path: toSlash(dir), description: "", author: "", shared: team.addons.has(name) });
    }
  }
  return out;
}

const STATE_NOTE: Record<SkillState, string> = {
  same: "",
  behind: ", kho có bản mới hơn",
  ahead: ", bản trên máy đã sửa, chưa gửi",
  diverged: ", cả hai bên đều đã đổi",
  unknown: ", khác bản trong kho",
};

export async function runListLocal(): Promise<Reply> {
  const [team, shared] = await Promise.all([teamNames(), sharedSkills()]);
  const skills = new Map<string, boolean>();
  const note = new Map<string, string>();
  for (const root of skillDirs()) {
    for (const n of listDirs(root)) {
      skills.set(n, team.skills.has(n));
      const st = stateOf(join(root, n), n, shared);
      if (st && !note.has(n)) note.set(n, STATE_NOTE[st]);
    }
  }
  const addons = new Map<string, boolean>();
  for (const root of await addonRoots()) for (const n of listDirs(root)) if (NAME_RE.test(n)) addons.set(n, team.addons.has(n));
  const fmt = (m: Map<string, boolean>, notes?: Map<string, string>) =>
    [...m].map(([n, inTeam]) => `- ${n}${inTeam ? ` (đã có trong kho chung${notes?.get(n) ?? ""})` : ""}`).join("\n") || "(không có)";
  return reply(
    `Skill trong ~/.claude/skills và ~/.claude-api/skills:\n${fmt(skills, note)}\n\nAddon Blender trên máy:\n${fmt(addons)}\n\n` +
      "Skill nằm trong thư mục .claude/skills của một dự án thì không có trong danh sách này, hãy truyền path của thư mục skill.",
  );
}

export async function runContribute(input: ContributeInput): Promise<Reply> {
  const kind = input.kind;
  if (kind !== "skill" && kind !== "addon") return reply("kind phải là 'skill' hoặc 'addon'.", true);

  let src: string | null = null;
  let name = input.name?.trim() ?? "";

  if (input.path) {
    if (!isAbsolute(input.path)) return reply("path phải là đường dẫn tuyệt đối tới thư mục skill/addon.", true);
    const p = resolve(input.path);
    if (!existsSync(p) || !statSync(p).isDirectory()) return reply(`Không thấy thư mục: ${p}`, true);
    src = p;
    if (!name) name = basename(p);
    const ok =
      kind === "skill"
        ? existsSync(resolve(p, "SKILL.md"))
        : existsSync(resolve(p, "__init__.py")) || existsSync(resolve(p, "blender_manifest.toml"));
    if (!ok) {
      return reply(kind === "skill" ? "Thư mục này không có SKILL.md." : "Thư mục này không có __init__.py hoặc blender_manifest.toml.", true);
    }
  } else {
    if (!name) return reply("Cần name hoặc path.", true);
    if (!NAME_RE.test(name)) return reply("Tên không hợp lệ. Dùng 2-64 ký tự gồm chữ, số, '-' hoặc '_'.", true);
    src = kind === "skill" ? findSkillSource(name) : findAddonSource(name, await addonRoots());
    if (!src) {
      return reply(
        kind === "skill"
          ? `Không thấy skill '${name}' trong ~/.claude/skills hoặc ~/.claude-api/skills. Nếu skill nằm trong .claude/skills của một dự án, hãy truyền path.`
          : `Không thấy addon '${name}' trong thư mục addons của Blender. Addon một file .py chưa được hỗ trợ.`,
        true,
      );
    }
  }
  if (!NAME_RE.test(name)) return reply(`Tên '${name}' không hợp lệ. Dùng 2-64 ký tự gồm chữ, số, '-' hoặc '_'.`, true);

  let diff: SkillDiff | null = null;
  let expectTree: string | undefined;
  let caution = "";
  if (kind === "skill" && (input.replace_existing || (await teamNames()).skills.has(name))) {
    const shared = await sharedSkills();
    const state = stateOf(src, name, shared);
    if (state === "same") return reply(`'${name}' trên máy giống hệt bản trong kho chung, không có gì để cập nhật.`);
    if (state === "behind") return reply(`'${name}' trên máy là bản cũ, kho chung đã có bản mới hơn. Không gửi.`, true);
    if (!shared || !state) return reply(`'${name}' chưa so được với bản trong kho chung. Chưa gửi gì. Hãy thử lại sau 1-2 phút.`, true);
    diff = diffFiles(contentFiles(src), shared[name].files);
    expectTree = shared[name].tree;
    if (state === "diverged") caution = "LƯU Ý: kho chung cũng đã có bản mới kể từ bản này bắt đầu sửa. Gửi lên sẽ bỏ phần mới đó. Hãy hỏi người dùng trước.\n";
    if (state === "unknown") caution = "LƯU Ý: không rõ bản nào mới hơn. Hãy cho người dùng xem danh sách file và hỏi họ có chắc bản này là bản mới không.\n";
  }

  const checked = checkContribution(kind, name, src);
  const errors = checked.issues.filter((i) => i.level === "error");
  const warnings = checked.issues.filter((i) => i.level === "warning");
  const report =
    `Nguồn: ${src}\nTên: ${name}\nSố file: ${checked.files.length}\nTác giả khai báo: ${checked.author || "(chưa có)"}\n` +
    (diff
      ? `So với kho chung:\n- Thêm: ${diff.added.join(", ") || "không"}\n- Sửa: ${diff.changed.join(", ") || "không"}\n- Xóa khỏi kho: ${diff.missing.join(", ") || "không"}\n${caution}`
      : "") +
    (errors.length ? `\nLỖI cần sửa trước khi gửi:\n${errors.map((i) => "- " + i.message).join("\n")}` : "") +
    (warnings.length ? `\nCẢNH BÁO (nên dọn trước khi gửi):\n${warnings.map((i) => "- " + i.message).join("\n")}` : "");
  if (errors.length) return reply(report + "\n\nChưa gửi gì. Hãy sửa các lỗi trên rồi gọi lại.");
  const flags = diff ? "replace_existing=true" + (caution ? " và overwrite_confirmed=true" : "") : "";
  const how = diff ? `\nĐây là bản cập nhật cho mục đã có trong kho. Người dùng xem danh sách trên và đồng ý thì khi gửi thêm ${flags}.` : "";
  if (input.dry_run) return reply(report + "\n\nKiểm tra đạt. Chưa gửi gì (dry_run)." + how);
  if (diff && (!input.replace_existing || (caution && !input.overwrite_confirmed))) return reply(report + "\n\nCHƯA GỬI." + how);

  if (!input.share_confirmed) {
    return reply(
      report +
        "\n\nCHƯA GỬI. Hãy hỏi người dùng: (1) đồng ý công khai nội dung này trong kho chung" +
        (kind === "addon" ? ", (2) addon này miễn phí và giấy phép cho phép chia sẻ lại" : "") +
        ". Họ đồng ý thì gọi lại với share_confirmed=true.",
    );
  }

  const login = await ensureSession(90_000);
  if (!login.session) return reply(login.message);

  try {
    const r = await submitContribution({
      kind,
      name,
      files: checked.files,
      author: checked.author,
      description: checked.description,
      issues: checked.issues,
      replace: Boolean(input.replace_existing),
      remove: diff?.missing,
      expectTree,
      s: login.session,
    });
    if (kind === "skill") recordSent(src);
    return reply(
      `Đã gửi đóng góp từ tài khoản GitHub '${login.session.login}'.\nPull Request: ${r.prUrl}\n` +
        (diff ? `Thêm ${diff.added.length}, sửa ${diff.changed.length}, xóa khỏi kho ${diff.missing.length} file${diff.missing.length ? ": " + diff.missing.join(", ") : ""}.\n` : "") +
        "Chủ repo sẽ duyệt. Sau khi được gộp, danh sách trên trang web tự cập nhật trong vài phút.",
    );
  } catch (e) {
    return reply("Gửi không thành công: " + (e instanceof Error ? e.message : String(e)), true);
  }
}

export function runLogout(): Reply {
  const who = currentLogin();
  const had = logout();
  return reply(had ? `Đã đăng xuất${who ? " tài khoản " + who : ""}.` : "Chưa đăng nhập.");
}

// ------------------------------------------------------------------ one-click contribution from the web page

/** Make SKILL.md's header valid: name must equal the folder name, and add the author the contributor typed (or put back the shared copy's). */
function patchFrontMatter(text: string, name: string, author: string, forceAuthor = false): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return text;
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = m[1].split(/\r?\n/);
  const setLine = (key: string, value: string, onlyIfMissing: boolean) => {
    const i = lines.findIndex((l) => new RegExp("^" + key + "[ \t]*:").test(l));
    if (i >= 0) {
      if (!onlyIfMissing || !lines[i].split(":").slice(1).join(":").trim()) lines[i] = `${key}: ${value}`;
    } else lines.push(`${key}: ${value}`);
  };
  setLine("name", name, false);
  if (author) setLine("author", JSON.stringify(author), !forceAuthor);
  return "---" + nl + lines.join(nl) + nl + "---" + text.slice(m[0].length);
}

export interface WebContributeInput {
  path?: string;
  author?: string;
  /** false/absent: only check. true: send (the user ticked the consent box on the page). */
  confirm?: boolean;
  /** Send a new version of a skill that is already in the shared list. */
  update?: boolean;
}

/** Check, and when confirmed submit, a skill/addon found by the local scan. The page never chooses arbitrary folders. */
const recentSends = new Map<string, { at: number; result: Promise<Record<string, unknown>> }>();

export async function webContribute(input: WebContributeInput): Promise<Record<string, unknown>> {
  if (!input.confirm) return webContributeOnce(input);
  // A repeated or retried request for the same item must not open a second Pull Request.
  // The content is part of the key, so a copy edited after sending is a new request.
  const path = toSlash(String(input.path ?? ""));
  const key = path + "|" + ((await localItems()).find((x) => x.path === path)?.hash ?? "");
  const prev = recentSends.get(key);
  if (prev && Date.now() - prev.at < 120_000) return prev.result;
  const result = webContributeOnce(input);
  recentSends.set(key, { at: Date.now(), result });
  try {
    const r = await result;
    if (r.ok !== true) recentSends.delete(key); // failed or needs sign-in: allow trying again
    return r;
  } catch (e) {
    recentSends.delete(key);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function webContributeOnce(input: WebContributeInput): Promise<Record<string, unknown>> {
  const wanted = toSlash(String(input.path ?? ""));
  const it = (await localItems()).find((x) => x.path === wanted);
  if (!it) return { ok: false, error: "Mục này không nằm trong danh sách quét trên máy. Tải lại trang rồi thử lại." };
  let diff: SkillDiff | null = null;
  let sharedAuthor = "";
  let expectTree: string | undefined;
  if (it.shared) {
    if (!input.update || it.kind !== "skill") return { ok: false, error: "Mục này đã có trong kho chung." };
    const shared = await sharedSkills();
    if (!shared || !it.state) return { ok: false, error: "Chưa so được với kho chung. Tải lại trang rồi thử lại." };
    if (it.state === "same") return { ok: false, error: "Bản trên máy giống hệt bản trong kho chung, không có gì để gửi." };
    if (it.state === "behind") return { ok: false, error: "Bản trên máy là bản cũ, kho chung đã có bản mới hơn. Vào tab Skill để cập nhật." };
    diff = diffFiles(contentFiles(it.path), shared[it.name].files);
    expectTree = shared[it.name].tree;
    sharedAuthor = await teamAuthor(it.name);
  }

  let tmp: string | null = null;
  try {
    let src = it.path;
    // An update keeps the name of whoever the skill is credited to in the shared list.
    const author = sharedAuthor || String(input.author ?? "").trim().slice(0, 80);
    if (it.kind === "skill") {
      const text = readFileSync(join(src, "SKILL.md"), "utf8");
      const fixed = patchFrontMatter(text, it.name, author, sharedAuthor !== "");
      if (fixed !== text) {
        tmp = mkdtempSync(join(tmpdir(), "team-contrib-"));
        const dest = join(tmp, it.name);
        cpSync(src, dest, { recursive: true });
        writeFileSync(join(dest, "SKILL.md"), fixed);
        src = dest;
      }
    }
    const checked = checkContribution(it.kind, it.name, src);
    const errors = checked.issues.filter((i) => i.level === "error").map((i) => i.message);
    const warnings = checked.issues.filter((i) => i.level === "warning").map((i) => i.message);
    const base = { ok: true, kind: it.kind, name: it.name, files: checked.files.length, author: checked.author, description: checked.description, errors, warnings, ...(diff ? { update: true, state: it.state, diff } : {}) };

    if (!input.confirm) return { ...base, stage: "check" };
    if (errors.length) return { ...base, ok: false, error: "Còn lỗi cần sửa trước khi gửi." };

    // Prefer the GitHub sign-in this machine already uses for git (no code to type); otherwise sign in with a code.
    const gitS = await gitSession(false);
    const login = gitS ? { session: gitS } : await ensureSession(1500);
    if (!login.session) return { ok: false, login: pendingLogin() };
    const r = await submitContribution({
      kind: it.kind,
      name: it.name,
      files: checked.files,
      author: checked.author,
      description: checked.description,
      issues: checked.issues,
      replace: diff !== null,
      remove: diff?.missing,
      expectTree,
      s: login.session,
    });
    if (it.kind === "skill") recordSent(it.path);
    return { ...base, stage: "sent", prUrl: r.prUrl, as: login.session.login };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

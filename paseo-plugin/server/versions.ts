/**
 * Compare a skill folder on this machine with the shared copy, by content (nobody has to bump a version number).
 *
 * The site publishes docs/skill-state.json (written by scripts/sync.py): for every skill, the fingerprint of the
 * current shared copy, of each file in it, and of every earlier shared copy. The fingerprint ignores line endings
 * and the `name:` / `author:` header lines, because contributing from the web page fills those in.
 * Keep contentFiles()/contentHash() in step with skill_files()/skill_hash() in scripts/sync.py.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { BASE_MARK, walk } from "./contribute";
import { pathKey, toSlash } from "./platform";

const STATE_URL = "https://minhdv-zz.github.io/team-skills/skill-state.json";
/**
 * Which shared copy each installed folder came from: {"<folder>": {base, sent, at}}.
 * "content:<fingerprint>" entries do the same for backed-up copies, wherever they are put back.
 */
const BASES_FILE = join(homedir(), ".team-skills", "skill-bases.json");

/**
 * same      identical to the shared copy
 * behind    an earlier shared copy, not edited here: safe to update
 * ahead     edited here, the shared copy has not moved since: can be sent
 * diverged  edited here and the shared copy moved as well
 * unknown   different, and there is no record of which copy it started from
 */
export type SkillState = "same" | "behind" | "ahead" | "diverged" | "unknown";

export interface SharedSkill {
  hash: string;
  files: Record<string, string>;
  past: string[];
  /** Git tree id of the shared folder these fingerprints were taken from. */
  tree?: string;
}
export type SharedSkills = Record<string, SharedSkill>;

export interface SkillDiff {
  /** Only in the local folder. */
  added: string[];
  changed: string[];
  /** Only in the shared copy. */
  missing: string[];
}

const sha = (data: Buffer | string) => createHash("sha1").update(data).digest("hex");

function normalized(rel: string, raw: Buffer): Buffer {
  if (raw.includes(0)) return raw; // binary
  // latin1 keeps every byte as one character, so nothing but the edits below can change
  let text = raw.toString("latin1").replace(/\r\n/g, "\n");
  if (rel === "SKILL.md") {
    const m = /^---\n([\s\S]*?)\n---/.exec(text);
    if (m) {
      const head = m[1].split("\n").filter((l) => !/^(?:name|author)[ \t]*:/.test(l));
      text = "---\n" + head.join("\n") + "\n---" + text.slice(m[0].length);
    }
  }
  return Buffer.from(text, "latin1");
}

export function contentFiles(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of walk(dir)) out[f.rel] = sha(normalized(f.rel, readFileSync(f.abs)));
  return out;
}

export function contentHash(files: Record<string, string>): string {
  const rels = Object.keys(files).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sha(rels.map((r) => `${r}\0${files[r]}\n`).join(""));
}

export function diffFiles(local: Record<string, string>, shared: Record<string, string>): SkillDiff {
  const l = Object.keys(local).sort();
  return {
    added: l.filter((r) => !(r in shared)),
    changed: l.filter((r) => r in shared && shared[r] !== local[r]),
    missing: Object.keys(shared).filter((r) => !(r in local)).sort(),
  };
}

let cache: { at: number; data: SharedSkills } | null = null;

/** The published fingerprints, or null when they cannot be read (the page then behaves as it did without them). */
export async function sharedSkills(): Promise<SharedSkills | null> {
  if (cache && Date.now() - cache.at < 15_000) return cache.data;
  try {
    const res = await fetch(STATE_URL + "?t=" + Date.now());
    if (!res.ok) return null;
    const j = (await res.json()) as { skills?: SharedSkills };
    if (!j.skills) return null;
    cache = { at: Date.now(), data: j.skills };
    return j.skills;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ which shared copy a folder started from

interface Base {
  /** Fingerprint of the shared copy this folder was last known to be equal to. */
  base?: string;
  /** Fingerprint sent in a Pull Request; becomes the base once it shows up in the shared list. */
  sent?: string;
  /** Set at install time: what the published list called the current copy then (it can lag behind the repository). */
  at?: string;
}

function loadBases(): Record<string, Base> {
  try {
    const j: unknown = JSON.parse(readFileSync(BASES_FILE, "utf8"));
    return j && typeof j === "object" ? (j as Record<string, Base>) : {};
  } catch {
    return {};
  }
}

const keyOf = (dir: string) => {
  try {
    return pathKey(toSlash(realpathSync(dir)));
  } catch {
    return pathKey(toSlash(dir));
  }
};

function editBases(edit: (all: Record<string, Base>) => void): void {
  try {
    const all = loadBases();
    const before = JSON.stringify(all);
    edit(all);
    if (JSON.stringify(all) === before) return;
    mkdirSync(join(homedir(), ".team-skills"), { recursive: true });
    const tmp = BASES_FILE + "." + process.pid + ".tmp";
    writeFileSync(tmp, JSON.stringify(all, null, 1));
    renameSync(tmp, BASES_FILE);
  } catch {
    /* only costs precision: the folder is reported as "unknown" instead of "ahead" */
  }
}

const setBase = (dir: string, next: Base) => editBases((all) => void (all[keyOf(dir)] = next));

/** Call right after copying a skill out of the repository. */
export function recordInstalled(dir: string, shared?: SharedSkill): void {
  setBase(dir, { base: contentHash(contentFiles(dir)), at: shared?.hash });
}

/**
 * Call before a folder is replaced or removed: if this copy is ever put back, it still counts from the shared copy it
 * was based on. The backup also gets a mark, for a copy that is edited before the page sees it again.
 */
export function recordBackup(dir: string, backup?: string): void {
  if (backup) {
    try {
      const { base, sent } = loadBases()[keyOf(dir)] ?? {};
      writeFileSync(join(backup, BASE_MARK), JSON.stringify({ base, sent }));
    } catch {
      /* same as in editBases */
    }
  }
  editBases((all) => {
    const { base, sent } = all[keyOf(dir)] ?? {};
    all["content:" + contentHash(contentFiles(dir))] = { base, sent };
  });
}

/** Call after a folder was uninstalled: whatever is put there later has nothing to do with it. */
export function forget(dirKey: string): void {
  editBases((all) => void delete all[dirKey]);
}
export { keyOf as folderKey };

/** Call after a Pull Request with this folder's content was opened. */
export function recordSent(dir: string): void {
  setBase(dir, { ...loadBases()[keyOf(dir)], sent: contentHash(contentFiles(dir)) });
}

/** A backup that was put back by hand: take over what its mark says, then drop the mark. */
function takeMark(dir: string): void {
  const file = join(dir, BASE_MARK);
  if (!existsSync(file)) return;
  try {
    const { base, sent } = JSON.parse(readFileSync(file, "utf8")) as Base;
    setBase(dir, { base, sent });
    rmSync(file, { force: true });
  } catch {
    setBase(dir, {});
  }
}

export function skillState(dir: string, shared: SharedSkill): SkillState {
  takeMark(dir);
  const local = contentHash(contentFiles(dir));
  const known = (h?: string) => !!h && (h === shared.hash || shared.past.includes(h));
  if (known(local)) {
    setBase(dir, { base: local, at: shared.hash });
    return local === shared.hash ? "same" : "behind";
  }
  const bases = loadBases();
  let rec = bases[keyOf(dir)];
  // Installed from a commit the published list does not know. Normal for a minute or two after a merge; once the
  // list has moved on without ever naming that copy, the shared one is newer.
  if (rec?.base === local) return !rec.at ? "unknown" : rec.at === shared.hash ? "same" : "behind";
  const restored = bases["content:" + local];
  if (restored) {
    rec = restored;
    setBase(dir, restored);
  }
  const base = known(rec?.sent) ? rec?.sent : rec?.base;
  if (!known(base)) return "unknown";
  return base === shared.hash ? "ahead" : "diverged";
}

/** State of an installed skill, or undefined when it cannot be told (not installed, not shared, site unreachable). */
export function stateOf(dir: string, name: string, shared: SharedSkills | null): SkillState | undefined {
  const s = shared && Object.hasOwn(shared, name) ? shared[name] : undefined;
  if (!s || !existsSync(join(dir, "SKILL.md"))) return undefined;
  try {
    return skillState(dir, s);
  } catch {
    return undefined;
  }
}

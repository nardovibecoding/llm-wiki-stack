#!/usr/bin/env node
/**
 * Tag index builder for a local markdown wiki.
 *
 * Usage:
 *   node search/build-index.mjs
 *
 * Optional config file:
 *   ~/.config/llm-wiki-stack/config.json
 *
 * Example:
 *   {
 *     "wiki_dirs": ["~/wiki"],
 *     "code_dirs": ["~/my-project/src"],
 *     "tag_index_file": "~/.cache/llm-wiki-stack/tag_index.json"
 *   }
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from "fs";
import { join, basename, dirname } from "path";
import { homedir } from "os";

const HOME = homedir();
const CONFIG_PATH = join(HOME, ".config", "llm-wiki-stack", "config.json");

function expandPath(p) {
  if (!p) return p;
  return p.startsWith("~/") ? join(HOME, p.slice(2)) : p;
}

let cfg = {};
try { cfg = JSON.parse(readFileSync(CONFIG_PATH, "utf-8")); } catch {}

const WIKI_DIRS = (cfg.wiki_dirs || [cfg.wiki_dir || "~/wiki"]).map(expandPath);
const CODE_DIRS = (cfg.code_dirs || []).map(expandPath);
const INDEX_FILE = expandPath(cfg.tag_index_file || "~/.cache/llm-wiki-stack/tag_index.json");

const TAG_RULES = [
  { tag: "ai", patterns: [/llm|gpt|embedding|transformer|model|agent/i] },
  { tag: "embeddings", patterns: [/embed|vector|cosine|semantic|bm25|minilm/i] },
  { tag: "security", patterns: [/security|audit|private.?key|auth|permission/i] },
  { tag: "memory", patterns: [/memory|recall|remember|notes?/i] },
  { tag: "config", patterns: [/config|settings|\.env|environment/i] },
  { tag: "github", patterns: [/github|repo|git\b|publish/i] },
  { tag: "testing", patterns: [/test|spec|assert|expect|jest|pytest/i] },
  { tag: "graph", patterns: [/graph|node|edge|wikilink|backlink/i] },
  { tag: "data", patterns: [/data|csv|json|pipeline|ingest|scrape/i] },
];

function walkDir(dir, files, category, maxDepth = 5, depth = 0) {
  if (depth >= maxDepth || !existsSync(dir)) return;

  let entries;
  try { entries = readdirSync(dir); } catch { return; }

  for (const entry of entries) {
    if (["node_modules", "dist", "__pycache__", ".venv", "venv", ".git"].includes(entry)) continue;

    const full = join(dir, entry);
    let stat;
    try { stat = statSync(full); } catch { continue; }

    if (stat.isDirectory()) {
      walkDir(full, files, category, maxDepth, depth + 1);
    } else if (/\.(md|py|ts|tsx|js|mjs|json|yaml|yml)$/.test(entry)) {
      files.push({ path: full, category });
    }
  }
}

function discoverFiles() {
  const files = [];
  for (const dir of WIKI_DIRS) walkDir(dir, files, "wiki", 8);
  for (const dir of CODE_DIRS) walkDir(dir, files, "code", 5);
  return files;
}

function tagFile(file) {
  const tags = new Set([file.category]);

  let content = "";
  try {
    content = readFileSync(file.path, "utf-8").slice(0, 2000);
  } catch {
    return [...tags];
  }

  const nameAndContent = basename(file.path) + " " + content;
  for (const rule of TAG_RULES) {
    for (const pat of rule.patterns) {
      if (pat.test(nameAndContent)) {
        tags.add(rule.tag);
        break;
      }
    }
  }

  return [...tags];
}

function main() {
  const files = discoverFiles();
  console.log(`Discovered ${files.length} files to index`);

  const tagIndex = {};
  const fileIndex = {};

  for (const file of files) {
    const tags = tagFile(file);
    const shortPath = file.path.replace(HOME + "/", "~/");
    fileIndex[shortPath] = tags;

    for (const tag of tags) {
      if (!tagIndex[tag]) tagIndex[tag] = [];
      tagIndex[tag].push(shortPath);
    }
  }

  const sortedTags = Object.entries(tagIndex)
    .sort((a, b) => b[1].length - a[1].length);

  const output = {
    updated: new Date().toISOString(),
    totalFiles: files.length,
    totalTags: sortedTags.length,
    tags: Object.fromEntries(sortedTags),
    files: fileIndex,
  };

  mkdirSync(dirname(INDEX_FILE), { recursive: true });
  writeFileSync(INDEX_FILE, JSON.stringify(output, null, 2));

  console.log(`Tag index saved to ${INDEX_FILE}`);
}

main();

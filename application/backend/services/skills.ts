/*
Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { promises as fs } from "fs";
import path from "path";

const SKILL_DIR = path.resolve(__dirname, "..", "gmpro-skills");
const REFERENCES_DIR = "references";

export interface Skill {
  name: string;
  description: string;
  instructions: string;
  references: string[];
}

let cachedSkill: Promise<Skill> | undefined;

function parseFrontmatter(markdown: string): { frontmatter: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(markdown);
  if (!match) {
    return { frontmatter: {}, body: markdown };
  }

  // Minimal parser for the top-level scalar and folded (>-) keys used by SKILL.md
  const frontmatter: Record<string, string> = {};
  let currentKey: string | undefined;
  for (const line of match[1].split(/\r?\n/)) {
    const keyMatch = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (keyMatch) {
      currentKey = keyMatch[1];
      const value = keyMatch[2].trim();
      frontmatter[currentKey] = /^[>|][-+]?$/.test(value) ? "" : value.replace(/^["']|["']$/g, "");
    } else if (currentKey && /^\s+\S/.test(line) && !/^\s+[A-Za-z0-9_-]+:/.test(line)) {
      frontmatter[currentKey] = `${frontmatter[currentKey]} ${line.trim()}`.trim();
    } else {
      currentKey = undefined;
    }
  }

  return { frontmatter, body: markdown.slice(match[0].length) };
}

async function readSkill(): Promise<Skill> {
  const markdown = await fs.readFile(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  const { frontmatter, body } = parseFrontmatter(markdown);
  const references = (await fs.readdir(path.join(SKILL_DIR, REFERENCES_DIR)))
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => `${REFERENCES_DIR}/${file}`);

  return {
    name: frontmatter.name || "route-optimization-api",
    description: frontmatter.description || "",
    instructions: body.trim(),
    references,
  };
}

/**
 * Loads the Route Optimization agent skill (gmpro-skills/SKILL.md)
 */
export function loadRouteOptimizationSkill(): Promise<Skill> {
  if (!cachedSkill) {
    cachedSkill = readSkill().catch((err) => {
      cachedSkill = undefined;
      throw err;
    });
  }
  return cachedSkill;
}

/**
 * Reads a reference file of the skill (e.g. "references/time_windows.md").
 * Only files listed in the skill's references directory may be read.
 */
export async function readSkillReference(reference: string): Promise<string> {
  const skill = await loadRouteOptimizationSkill();
  const normalized = reference.trim().replace(/^\.?\//, "");
  const match = skill.references.find(
    (ref) => ref === normalized || ref === `${REFERENCES_DIR}/${normalized}`
  );
  if (!match) {
    throw new Error(
      `Unknown skill reference "${reference}". Available references: ${skill.references.join(", ")}`
    );
  }
  return fs.readFile(path.join(SKILL_DIR, match), "utf8");
}

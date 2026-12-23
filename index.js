/* dsh-blocks host half: register the bundled generation guide as a runtime skill.
 * The rendering lives entirely in the client half (client.js). */
import { readFileSync } from 'node:fs';

const SKILL_URL = new URL('./guides/SKILL.md', import.meta.url);
const SKILL_DESCRIPTION = 'When a chat reply needs a compact structured visual block (callout, metrics, chart, comparison, timeline, steps, progress bars, key-value facts, four-quadrant matrix, or an enhanced table) in the dsh-blocks format.';
const SKILL_WHEN = 'Use when a reply would be clearer with a small structured block: a highlighted conclusion, two to six key numbers, a short trend, a two-option comparison, a short timeline or numbered procedure, progress toward a goal, key-value facts, a 2x2 decision matrix, or a captioned table that needs to scroll on phones.';

function loadSkillContent() {
  // Read on every apply: the guide can change on disk while this module instance stays cached.
  try {
    const raw = readFileSync(SKILL_URL, 'utf8');
    return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
  } catch (error) {
    return '';
  }
}

/**
 * Register dsh-blocks' bundled skill when the host exposes the skills service.
 * A profile without that service simply gets no skill: the client renderer does not depend on it.
 */
export function apply(ctx) {
  try {
    if (!ctx || typeof ctx.inject !== 'function') return;
    ctx.inject(['skills'], (scoped) => {
      const content = loadSkillContent();
      if (!content || !scoped.skills || typeof scoped.skills.register !== 'function') return;
      scoped.effect(() => scoped.skills.register({
        name: 'dsh-blocks',
        description: SKILL_DESCRIPTION,
        whenToUse: SKILL_WHEN,
        source: 'bundled',
        path: 'guides/SKILL.md',
        content,
        invocation: { modelInvocable: true, userInvocable: true },
      }), 'dsh-blocks: bundled generation guide');
    });
  } catch (error) {
    try { console.error('dsh-blocks: host apply failed', error); } catch (ignored) { /* noop */ }
  }
}

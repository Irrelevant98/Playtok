import type {ModerationPolicy, ModerationResult} from '../types';

export const DEFAULT_RESTRICTED_WORDS: string[] = [
  'stupid',
  'idiot',
  'dumb',
  'loser',
  'hate you',
  'shut up',
  'ugly',
  'freak',
  'kill you',
  'hurt you',
  'beat you up',
  'punch you',
  'go away forever',
  'nobody likes you',
  'worthless',
  'weirdo',
  'creep',
  'jerk',
];

export const DEFAULT_MODERATION_POLICY: ModerationPolicy = {
  ownerAdultUid: 'local_adult',
  customRestrictedWords: [...DEFAULT_RESTRICTED_WORDS],
  blockInsults: true,
  blockThreats: true,
  blockPersonalInfo: true,
  useCustomDictionary: true,
  autoAction: 'hold',
  maxCommentLength: 280,
  updatedAtMs: Date.now(),
};

const THREAT_PATTERNS: RegExp[] = [
  /\b(kill|hurt|stab|shoot|punch|hit|beat)\s+(you|him|her|them|everyone|u)\b/i,
  /\bi('?ll| will| am going to| gonna)\s+(hurt|find|beat|destroy|wreck|attack)\b/i,
  /\b(find|come to)\s+(your|ur)\s+(house|home|school|address)\b/i,
  /\b(die|kys|go die)\b/i,
];

const INSULT_PATTERNS: RegExp[] = [
  /\byou('?re| are)\s+(so\s+)?(stupid|dumb|ugly|worthless|pathetic|an idiot|a loser|a freak|a jerk)\b/i,
  /\b(shut up|stfu|hate you|nobody likes you|drop dead)\b/i,
  /\b(stupid|idiot|moron|loser|jerk|bully|weirdo|creep)\b/i,
];

const PII_PATTERNS: {label: string; regex: RegExp}[] = [
  {label: 'email address', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i},
  {
    label: 'phone number',
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/,
  },
  {
    label: 'street address',
    regex:
      /\b\d{1,5}\s+[a-zA-Z0-9.\s]{2,24}\s+(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|way|place|pl)\b\.?/i,
  },
  {
    label: 'personal location or school detail',
    regex: /\b(my address is|i live at|my phone number is|call me at|my school is|my password is|my real name is|my last name is|meet me at)\b/i,
  },
  {label: 'private link', regex: /https?:\/\/|www\./i},
  {label: 'number sequence', regex: /\b\d{3}-\d{2}-\d{4}\b|\b\d{9,}\b/},
];

function normalizeForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Evaluates a child's comment locally against the adult's moderation policy.
 * Matches the backend /api/moderation/check engine for consistent offline/online safety.
 */
export function evaluateCommentModerationLocal(
  rawText: string,
  policy: ModerationPolicy = DEFAULT_MODERATION_POLICY,
): ModerationResult {
  const text = rawText.trim();
  const maxLen = Math.min(500, Math.max(40, policy.maxCommentLength || 280));
  if (!text) {
    return {
      status: 'blocked',
      flags: ['empty'],
      reason: 'Comment cannot be empty.',
      childMessage: 'Write a friendly thought first before sending!',
      matchedTerms: [],
    };
  }
  if (text.length > maxLen) {
    return {
      status: 'blocked',
      flags: ['length'],
      reason: `Exceeded maximum comment length (${maxLen} characters).`,
      childMessage: `That note is a little too long. Try keeping it under ${maxLen} characters!`,
      matchedTerms: [],
    };
  }

  const normalized = normalizeForMatch(text);
  const flags: string[] = [];
  const matchedTerms: string[] = [];

  // 1. Personal Information (highest priority safety rule)
  if (policy.blockPersonalInfo) {
    for (const rule of PII_PATTERNS) {
      if (rule.regex.test(text)) {
        flags.push('personal_info');
        matchedTerms.push(rule.label);
      }
    }
  }

  // 2. Threats & violence
  if (policy.blockThreats) {
    for (const rx of THREAT_PATTERNS) {
      const m = text.match(rx) || normalized.match(rx);
      if (m) {
        flags.push('threat');
        matchedTerms.push(m[0]);
      }
    }
  }

  // 3. Insults & harassment
  if (policy.blockInsults) {
    for (const rx of INSULT_PATTERNS) {
      const m = text.match(rx) || normalized.match(rx);
      if (m) {
        flags.push('insult_harassment');
        matchedTerms.push(m[0]);
      }
    }
  }

  // 4. Adult-configured custom restricted word & phrase dictionary
  if (policy.useCustomDictionary && Array.isArray(policy.customRestrictedWords)) {
    for (const entry of policy.customRestrictedWords) {
      const clean = entry.trim().toLowerCase();
      if (!clean || clean.length < 2) continue;
      const normEntry = normalizeForMatch(clean);
      const rx = new RegExp(`(^|[^a-z0-9])${escapeRegex(normEntry)}([^a-z0-9]|$)`, 'i');
      if (rx.test(normalized) || rx.test(text.toLowerCase())) {
        flags.push('restricted_term');
        matchedTerms.push(clean);
      }
    }
  }

  const uniqueFlags = Array.from(new Set(flags));
  const uniqueTerms = Array.from(new Set(matchedTerms)).slice(0, 8);

  if (uniqueFlags.length === 0) {
    return {
      status: 'published',
      flags: [],
      reason: 'Passed automatic safety checks.',
      childMessage: '',
      matchedTerms: [],
    };
  }

  // Personal info & threats default to hard block if adult selected block, else hold safely
  const isSeriousSafety =
    uniqueFlags.includes('personal_info') || uniqueFlags.includes('threat');
  const status = policy.autoAction === 'block' || isSeriousSafety ? 'blocked' : 'held';

  let childMessage =
    'Your grown-up is taking a quick look at this message before it appears for friends.';
  let reason = `Flagged by moderation (${uniqueFlags.join(', ')}).`;

  if (uniqueFlags.includes('personal_info')) {
    childMessage =
      'Whoa, good catch! It looks like your message shares private details like an email, phone number, address, school, or link. Keep those private to stay safe!';
    reason = 'Blocked possible personal information (PII) or external link.';
  } else if (uniqueFlags.includes('threat')) {
    childMessage =
      'Kids Playground is a safe space for everyone. That message sounded scary or hurtful, so it was not posted. Your grown-up was notified.';
    reason = 'Detected threatening or violent language.';
  } else if (uniqueFlags.includes('insult_harassment') || uniqueFlags.includes('restricted_term')) {
    childMessage =
      status === 'blocked'
        ? 'Let’s keep comments kind! Some words in your message aren’t allowed here, so it wasn’t posted. Try saying it in a friendlier way!'
        : 'Hmm, one of the words in your note might be unkind or on your family’s pause list. We saved it for your grown-up to review first!';
    reason =
      status === 'blocked'
        ? 'Blocked insult, harassment, or restricted phrase.'
        : 'Held for adult review due to restricted wording.';
  }

  return {
    status,
    flags: uniqueFlags,
    reason,
    childMessage,
    matchedTerms: uniqueTerms,
  };
}

/**
 * Runs comment moderation on the server (/api/moderation/check) and falls back
 * gracefully to the identical local policy engine when offline.
 */
export async function checkCommentModeration(
  text: string,
  policy: ModerationPolicy,
): Promise<ModerationResult> {
  try {
    const resp = await fetch('/api/moderation/check', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        text,
        policy: {
          customRestrictedWords: policy.customRestrictedWords.slice(0, 200),
          blockInsults: policy.blockInsults,
          blockThreats: policy.blockThreats,
          blockPersonalInfo: policy.blockPersonalInfo,
          useCustomDictionary: policy.useCustomDictionary,
          autoAction: policy.autoAction,
          maxCommentLength: policy.maxCommentLength,
        },
      }),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return evaluateCommentModerationLocal(text, policy);
    }
    return (await resp.json()) as ModerationResult;
  } catch {
    return evaluateCommentModerationLocal(text, policy);
  }
}

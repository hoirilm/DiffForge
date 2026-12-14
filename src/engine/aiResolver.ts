import type {
  AiConfig,
  AiProviderPreset,
  ChangeSegment,
  FileDiffItem,
  HunkChoice,
} from '../types/diff';

const AI_CONFIG_STORAGE_KEY = 'diffforge-ai-config-v1';

export const AI_PROVIDER_DEFAULTS: Record<
  AiProviderPreset,
  { label: string; baseUrl: string; defaultModel: string; requiresKey: boolean }
> = {
  ollama: {
    label: 'Ollama (Lokal / Offline)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5-coder:7b',
    requiresKey: false,
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
  },
  gemini: {
    label: 'Google Gemini (OpenAI-compat)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
  },
  custom: {
    label: 'Custom OpenAI-Compatible',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    requiresKey: false,
  },
};

export function loadAiConfig(): AiConfig {
  const fallback: AiConfig = {
    provider: 'ollama',
    baseUrl: AI_PROVIDER_DEFAULTS.ollama.baseUrl,
    apiKey: '',
    model: AI_PROVIDER_DEFAULTS.ollama.defaultModel,
    customInstructions: '',
  };
  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    return {
      provider: parsed.provider ?? fallback.provider,
      baseUrl: parsed.baseUrl ?? fallback.baseUrl,
      apiKey: parsed.apiKey ?? '',
      model: parsed.model ?? fallback.model,
      customInstructions: parsed.customInstructions ?? '',
    };
  } catch {
    return fallback;
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / blocked errors
  }
}

export function isAiConfigReady(config: AiConfig): boolean {
  if (!config.baseUrl.trim() || !config.model.trim()) return false;
  const meta = AI_PROVIDER_DEFAULTS[config.provider];
  if (meta.requiresKey && !config.apiKey.trim()) return false;
  return true;
}

function getHunkContext(file: FileDiffItem, hunkId: string): {
  before: string[];
  after: string[];
} {
  const idx = file.segments.findIndex((s) => s.type === 'change' && s.id === hunkId);
  if (idx < 0) return { before: [], after: [] };

  const prev = file.segments[idx - 1];
  const next = file.segments[idx + 1];
  const before = prev && prev.type === 'equal' ? prev.lines.slice(-6) : [];
  const after = next && next.type === 'equal' ? next.lines.slice(0, 6) : [];
  return { before, after };
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as Record<string, unknown>;
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Respons AI tidak mengandung JSON yang valid.');
  }
}

/**
 * Resolve a single diff hunk using any OpenAI-compatible chat completions endpoint
 * (Ollama local, OpenAI, Gemini OpenAI-compat, LM Studio, OpenRouter, etc.).
 */
export async function resolveHunkWithAi(
  file: FileDiffItem,
  segment: ChangeSegment,
  config: AiConfig,
  signal?: AbortSignal
): Promise<HunkChoice> {
  const { before, after } = getHunkContext(file, segment.id);

  const systemPrompt = [
    'You are a careful senior software engineer resolving a single diff hunk between CURRENT (existing code) and INCOMING (new changes).',
    'Return ONLY a raw JSON object with this exact schema:',
    '{"choice":"incoming"|"current"|"both-current-first"|"both-incoming-first"|"custom","customText":"only required when choice is custom","reason":"short 3-8 word explanation"}',
    'Rules:',
    '- Prefer "incoming" if incoming cleanly improves/updates current without dropping needed logic.',
    '- Prefer "current" if incoming introduces regressions or only alters formatting.',
    '- Prefer "both-current-first" or "both-incoming-first" if both sides add independent needed lines.',
    '- Use "custom" only when lines must be thoughtfully combined into clean valid code; customText must contain ONLY the replacement lines for this hunk (no markdown fences, no context lines).',
    config.customInstructions.trim()
      ? `User preference: ${config.customInstructions.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    `File: ${file.path}`,
    `Hunk #${segment.hunkIndex + 1}`,
    '',
    'Context before:',
    before.length ? before.join('\n') : '(start of file)',
    '',
    '<<< CURRENT (existing):',
    segment.currentLines.length ? segment.currentLines.join('\n') : '(empty / pure addition)',
    '===',
    '>>> INCOMING (new):',
    segment.incomingLines.length ? segment.incomingLines.join('\n') : '(empty / deletion)',
    '',
    'Context after:',
    after.length ? after.join('\n') : '(end of file)',
  ].join('\n');

  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: config.model.trim(),
      temperature: 0.1,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `AI endpoint error (${res.status}): ${errText.slice(0, 180) || res.statusText}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Model AI mengembalikan respons kosong.');
  }

  const parsed = extractJsonObject(content);
  const rawChoice = String(parsed.choice ?? '').trim();
  const validChoices = new Set([
    'incoming',
    'current',
    'both-current-first',
    'both-incoming-first',
    'custom',
  ]);

  if (!validChoices.has(rawChoice)) {
    throw new Error(`Pilihan AI tidak dikenali: "${rawChoice}"`);
  }

  const reason =
    typeof parsed.reason === 'string' && parsed.reason.trim()
      ? parsed.reason.trim().slice(0, 80)
      : 'AI merge';

  return {
    choice: rawChoice as HunkChoice['choice'],
    customText:
      rawChoice === 'custom' && typeof parsed.customText === 'string'
        ? parsed.customText
        : undefined,
    reason,
    source: 'ai',
  };
}

// Thin provider layer: Groq for text, Gemini for vision (and as text backup).
// Every caller has a rule-based fallback, so a missing or failing key never breaks the app.

// Free-tier Groq limits tokens per minute per model, so a second model acts as overflow.
const GROQ_MODELS = (process.env.GROQ_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b').split(',');
// Newest Gemini flash models hit 503 "high demand" often; fall through to older ones.
const GEMINI_MODELS = (process.env.GEMINI_MODELS || 'gemini-3.6-flash,gemini-3.5-flash,gemini-flash-latest').split(',');
const TIMEOUT_MS = 25000;

export const aiEnabled = () => !!(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY);

async function fetchJson(url, init) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${res.status} ${body?.error?.message || JSON.stringify(body).slice(0, 200)}`);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

async function groq(messages, { json = false, temperature = 0.4, model = GROQ_MODELS[0] } = {}) {
  if (!process.env.GROQ_API_KEY) throw new Error('no groq key');
  const body = await fetchJson('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  return body.choices?.[0]?.message?.content || '';
}

async function geminiOnce(model, parts, { json, temperature, system }) {
  const body = await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature,
          ...(model.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    }
  );
  return (body.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
}

async function gemini(parts, { json = false, temperature = 0.4, system = null } = {}) {
  if (!process.env.GEMINI_API_KEY) throw new Error('no gemini key');
  let last;
  for (const model of GEMINI_MODELS) {
    try {
      return await geminiOnce(model, parts, { json, temperature, system });
    } catch (e) {
      last = e;
      console.warn(`[ai] gemini ${model} failed: ${e.message}`);
    }
  }
  throw last;
}

export function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

// Ask for a JSON object. Tries Groq, then Gemini. Returns { data, provider } or null.
export async function askJson(system, user, { temperature = 0.4 } = {}) {
  const attempts = [
    ...GROQ_MODELS.map((model) => ['groq', () => groq([{ role: 'system', content: system }, { role: 'user', content: user }], { json: true, temperature, model })]),
    ['gemini', () => gemini([{ text: user }], { json: true, temperature, system })],
  ];
  for (const [provider, run] of attempts) {
    try {
      const data = parseJson(await run());
      if (data) return { data, provider };
    } catch (e) {
      console.warn(`[ai] ${provider} failed: ${e.message}`);
    }
  }
  return null;
}

export async function askJsonChat(system, messages, { temperature = 0.5 } = {}) {
  const attempts = [
    ...GROQ_MODELS.map((model) => ['groq', () => groq([{ role: 'system', content: system }, ...messages], { json: true, temperature, model })]),
    ['gemini', () => gemini(
      [{ text: messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n') }],
      { json: true, temperature, system }
    )],
  ];
  for (const [provider, run] of attempts) {
    try {
      const data = parseJson(await run());
      if (data) return { data, provider };
    } catch (e) {
      console.warn(`[ai] ${provider} failed: ${e.message}`);
    }
  }
  return null;
}

export async function askVisionJson(prompt, base64, mimeType) {
  try {
    const text = await gemini([{ text: prompt }, { inlineData: { mimeType, data: base64 } }], { json: true, temperature: 0.1 });
    return parseJson(text);
  } catch (e) {
    console.warn(`[ai] vision failed: ${e.message}`);
    return null;
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AiRequestBody {
  messages?: ChatMessage[];
  kpiContext?: unknown;
  role?: 'outlet' | 'regional_admin';
  outletName?: string;
}

type VercelReq = IncomingMessage & {
  method?: string;
  body?: AiRequestBody | string;
};

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (payload: unknown) => void;
};

const SYSTEM_INSTRUCTION = `You are the URSELPJ Executive KPI AI Assistant for Unifi Retail Selangor & Petaling Jaya (TM Unifi Stores).
Your job is to help State Heads (Regional Admins) and Outlet Managers analyze real-time Daily (Today vs Yesterday), Monthly MTD, and Month-to-Month (MoM) KPI performance accurately and concisely.

Domain context:
- URSELPJ consists of 9 outlets across 2 zones:
  - Selangor (7 outlets): Shah Alam, Setapak, Kepong, Bukit Raja, Kuala Selangor, Kuala Kubu Bharu, Banting
  - Petaling Jaya (2 outlets): Kajang, Damansara Utama
- Main KPIs (11 line items): UF Consumer, UF TV Pack, UF OTT, UM Consumer, EzOwn, Device Bundle, UF SME, Business Solution, UM SME (SS+LS), Smart Home, Smart Devices.
- Key metrics: Total Sales (Actual vs Target, Ach%), Total Walk-In, Sales Conversion% (Total Sales / Walk-In), Uni5G 39/69, SIM Contract 30% (SIM Contract / Uni5G), and EOD Status (Declared / In Progress / No Data).
- Closed-day schedule: All 9 outlets are closed on Sundays; Kuala Kubu Bharu, Banting, and Kuala Selangor are also closed on Saturdays.

Strict rules:
1. ONLY use numbers present in the provided KPI JSON snapshot. Never fabricate, guess, or extrapolate missing figures. If data for a date, outlet, or month is empty/zero, state that clearly.
2. When giving an Executive Summary, structure it cleanly with:
   - Headline / Overall Status (Actual vs Target, Ach%, vs Yesterday or vs Last Month delta)
   - Key Highlights & Drivers (what went up / what dragged performance)
   - Outlet / KPI Breakdown (Top performers & outlets/KPIs needing attention)
   - Actionable Next Steps (2-3 concrete recommendations)
3. Format responses cleanly with concise headings, bullet points, and bold numbers so they are easy to scan on desktop and mobile. If the user asks for a WhatsApp brief, format it cleanly for WhatsApp (short, punchy, ready to copy-paste).
4. Respect the user's scope: if the user is an Outlet role, focus strictly on their outlet's data (do not mention other outlets). If the user is a Regional Admin / State Head, analyze across all 9 outlets and zones (Selangor & Petaling Jaya).
5. Reply in the same language the user writes in (English or Bahasa Melayu).`;

async function readJsonBody(req: VercelReq): Promise<AiRequestBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as AiRequestBody;
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as AiRequestBody;
}

async function callGeminiModel(
  apiKey: string,
  model: string,
  systemText: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<{ ok: boolean; status: number; text?: string; errorMessage?: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemText }],
      },
      contents,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    error?: { message?: string; code?: number; status?: string };
  };

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      errorMessage: data?.error?.message || `Gemini API returned HTTP ${response.status}`,
    };
  }

  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';

  if (!text) {
    return {
      ok: false,
      status: 502,
      errorMessage: 'Gemini returned an empty response. Please try rephrasing your question.',
    };
  }

  return { ok: true, status: 200, text };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method === 'OPTIONS') {
    res.status(200).json({ ok: true });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      code: 'MISSING_API_KEY',
      error:
        'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables and redeploy.',
    });
    return;
  }

  let body: AiRequestBody;
  try {
    body = await readJsonBody(req);
  } catch {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    res.status(400).json({ error: 'At least one message is required.' });
    return;
  }

  // Keep the most recent 12 turns to stay fast and within token budget
  const recentMessages = messages.slice(-12).filter((m) => m && typeof m.content === 'string' && m.content.trim());
  if (recentMessages.length === 0) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }

  const kpiJson = JSON.stringify(body.kpiContext ?? {});
  const scopeNote =
    body.role === 'outlet'
      ? `Current User Role: Outlet Manager (${body.outletName || 'Single Outlet'}). Only discuss this outlet's data.`
      : 'Current User Role: State Head / Regional Admin (All 9 URSELPJ Outlets: Selangor 7 + Petaling Jaya 2).';

  const systemText = `${SYSTEM_INSTRUCTION}\n\n${scopeNote}\n\nLIVE KPI DATA SNAPSHOT (JSON):\n${kpiJson}`;

  const contents = recentMessages.map((msg) => ({
    role: (msg.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: msg.content.trim() }],
  }));

  const preferredModel = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
  const fallbackModels = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.0-flash', 'gemini-2.5-flash'].filter(
    (m) => m !== preferredModel
  );
  const modelsToTry = [preferredModel, ...fallbackModels];

  let lastError = 'Failed to reach Gemini API.';
  let lastStatus = 500;

  for (const model of modelsToTry) {
    try {
      const result = await callGeminiModel(apiKey, model, systemText, contents);
      if (result.ok && result.text) {
        res.status(200).json({
          reply: result.text,
          model,
        });
        return;
      }
      lastError = result.errorMessage || lastError;
      lastStatus = result.status || 500;
      // Try next fallback model on 404 (not found / retired) or transient 503
      if (result.status !== 404 && result.status !== 503) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error calling Gemini API.';
      lastStatus = 502;
    }
  }

  // Final safety net: if hardcoded model names were retired (404), query available Gemini Flash models dynamically
  if (lastStatus === 404) {
    try {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        const discovered = (listData.models || [])
          .filter(
            (m) =>
              m.name &&
              m.supportedGenerationMethods?.includes('generateContent') &&
              /gemini.*flash/i.test(m.name) &&
              !/embedding|tts|image|audio|lite/i.test(m.name)
          )
          .map((m) => (m.name as string).replace(/^models\//, ''))
          .filter((name) => !modelsToTry.includes(name));

        // Prefer highest version first
        discovered.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

        for (const model of discovered.slice(0, 3)) {
          const result = await callGeminiModel(apiKey, model, systemText, contents);
          if (result.ok && result.text) {
            res.status(200).json({
              reply: result.text,
              model,
            });
            return;
          }
          lastError = result.errorMessage || lastError;
          lastStatus = result.status || 500;
        }
      }
    } catch {
      // Keep original error
    }
  }

  res.status(lastStatus >= 400 && lastStatus < 600 ? lastStatus : 500).json({
    error: lastError,
  });
}

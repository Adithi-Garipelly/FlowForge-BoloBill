import { GoogleGenAI, Type } from '@google/genai';

export interface GeminiCommandInterpretation {
  intent:
    | 'ESTIMATE_ADD_ITEMS'
    | 'ESTIMATE_MODIFY'
    | 'ESTIMATE_ACTION'
    | 'RECORD_CREDIT'
    | 'RECORD_PAYMENT'
    | 'QUERY_DUES'
    | 'UNKNOWN';
  items?: Array<{
    productQuery: string;
    brand?: string;
    spec?: string;
    quantity: number;
  }>;
  modification?: {
    action: 'add_more' | 'set_quantity' | 'remove';
    targetQuery: string;
    quantity?: number;
  };
  estimateAction?: 'generate' | 'cancel';
  customerName?: string;
  amountRupees?: number;
  dueDateOffsetDays?: number;
  description?: string;
  duesQueryType?: 'all_owing' | 'customer_balance' | 'above_threshold' | 'today_collection';
  thresholdRupees?: number;
}

let geminiDisabledReason: string | null = null;

export function isGeminiConfigured(): boolean {
  if (geminiDisabledReason !== null) {
    return false;
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiStatusNote(): string | null {
  return geminiDisabledReason;
}

export async function interpretWithGemini(
  transcript: string,
  catalogueSummary: Array<{ name: string; brand: string; specification: string; category: string }>,
  customerNames: string[]
): Promise<GeminiCommandInterpretation | null> {
  if (!isGeminiConfigured()) {
    return null;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a command parser for Manisha Electricals (an electrical shop in Nirmal, Telangana).
Workers speak English, Telugu (or Telugu in Latin script), Hindi (or Hinglish), or mixed-language commands.
Extract the structured business intent accurately. NEVER invent prices.
Known catalogue items: ${catalogueSummary
      .map((p) => `${p.brand} ${p.name} (${p.specification})`)
      .join('; ')}
Known customers: ${customerNames.join(', ')}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Parse this shop voice command: "${transcript}"`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              description:
                'One of ESTIMATE_ADD_ITEMS, ESTIMATE_MODIFY, ESTIMATE_ACTION, RECORD_CREDIT, RECORD_PAYMENT, QUERY_DUES, UNKNOWN',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  productQuery: { type: Type.STRING },
                  brand: { type: Type.STRING },
                  spec: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                },
                required: ['productQuery', 'quantity'],
              },
            },
            modification: {
              type: Type.OBJECT,
              properties: {
                action: { type: Type.STRING },
                targetQuery: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
              },
            },
            estimateAction: { type: Type.STRING },
            customerName: { type: Type.STRING },
            amountRupees: { type: Type.NUMBER },
            dueDateOffsetDays: { type: Type.INTEGER },
            description: { type: Type.STRING },
            duesQueryType: { type: Type.STRING },
            thresholdRupees: { type: Type.NUMBER },
          },
          required: ['intent'],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as GeminiCommandInterpretation;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/403|PERMISSION_DENIED|API_KEY_INVALID|400|billing|free tier/i.test(msg)) {
      geminiDisabledReason =
        'Gemini API key billing is not active on this project; running deterministic parser.';
    }
    return null;
  }
}

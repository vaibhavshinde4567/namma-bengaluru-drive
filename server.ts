import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function createGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GroundedPlaceLink {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: string[];
}

interface RawGroundingChunk {
  maps?: {
    title?: string;
    uri?: string;
    placeId?: string;
    placeAnswerSources?: {
      reviewSnippets?: Array<{
        text?: string;
        reviewText?: string;
        authorAttribution?: { displayName?: string };
      }>;
    };
  };
}

function extractGroundedPlaces(chunks: RawGroundingChunk[] | undefined): GroundedPlaceLink[] {
  if (!Array.isArray(chunks)) return [];
  const seen: Record<string, boolean> = {};
  const results: GroundedPlaceLink[] = [];

  for (const chunk of chunks) {
    const maps = chunk?.maps;
    const uri = typeof maps?.uri === 'string' ? maps.uri : '';
    if (!uri || seen[uri]) continue;
    seen[uri] = true;

    const rawSnippets = maps?.placeAnswerSources?.reviewSnippets;
    const reviewSnippets: string[] = Array.isArray(rawSnippets)
      ? rawSnippets
          .map((item) => {
            if (typeof item?.text === 'string' && item.text.trim()) return item.text.trim();
            if (typeof item?.reviewText === 'string' && item.reviewText.trim()) {
              return item.reviewText.trim();
            }
            return '';
          })
          .filter(Boolean)
          .slice(0, 2)
      : [];

    results.push({
      title: typeof maps?.title === 'string' && maps.title.trim() ? maps.title.trim() : 'Google Maps Place',
      uri,
      placeId: typeof maps?.placeId === 'string' ? maps.placeId : undefined,
      reviewSnippets,
    });
  }

  return results;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/maps-config', (_req: Request, res: Response) => {
    const mapsApiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.json({ mapsApiKey });
  });

  app.post('/api/maps-grounding', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        query?: unknown;
        lat?: unknown;
        lng?: unknown;
        district?: unknown;
      };
      const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';
      if (!rawQuery) {
        res.status(400).json({ error: 'Please enter a Bengaluru place or route question.' });
        return;
      }

      const ai = createGenAIClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is unavailable on the server. Configure GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const latitude =
        typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : 12.9716;
      const longitude =
        typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : 77.5946;
      const district = typeof body.district === 'string' ? body.district.trim() : '';

      const prompt = district
        ? `You are a local Bengaluru driving & city advisor. The user is currently focused on ${district} (${latitude.toFixed(4)}, ${longitude.toFixed(4)}). Using Google Maps grounding, answer clearly in Markdown with specific places, landmarks, traffic/parking tips, and why each spot stands out:\n\n${rawQuery.slice(0, 600)}`
        : `You are a local Bengaluru driving & city advisor near (${latitude.toFixed(4)}, ${longitude.toFixed(4)}). Using Google Maps grounding, answer clearly in Markdown with specific places, landmarks, and practical local tips:\n\n${rawQuery.slice(0, 600)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude,
                longitude,
              },
            },
          },
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks as
        | RawGroundingChunk[]
        | undefined;

      res.json({
        answer: response.text || 'No grounded summary returned for this query.',
        places: extractGroundedPlaces(chunks),
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Maps grounding request failed.';
      let friendly = rawMessage;
      try {
        const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            error?: { message?: string; status?: string };
          };
          if (parsed?.error?.message) {
            friendly = parsed.error.message.split('For more information')[0].trim();
          }
        }
      } catch {
        // keep original message if not JSON
      }

      const isQuota =
        rawMessage.includes('429') ||
        rawMessage.includes('RESOURCE_EXHAUSTED') ||
        rawMessage.toLowerCase().includes('quota');
      const status = isQuota ? 429 : 500;
      res.status(status).json({
        error: isQuota
          ? 'Gemini City Advisor rate limit reached temporarily. Please wait a moment and try again.'
          : friendly,
        status: isQuota ? 'RESOURCE_EXHAUSTED' : 'INTERNAL_ERROR',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Namma Driving server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

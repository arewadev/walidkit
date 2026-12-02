import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

function readDirRecursive(dir: string, baseDir: string): { path: string; content: string }[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: { path: string; content: string }[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...readDirRecursive(full, baseDir));
    } else {
      results.push({
        path: path.relative(baseDir, full),
        content: fs.readFileSync(full, 'utf-8'),
      });
    }
  }
  return results;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const DEVICE_DIMENSIONS: Record<string, { width: number; height: number; label: string }> = {
  'android-phone': { width: 412, height: 915, label: 'Android Phone (Pixel)' },
  'android-tablet': { width: 1280, height: 800, label: 'Android Tablet' },
  'iphone': { width: 393, height: 852, label: 'iPhone 16' },
  'desktop': { width: 1440, height: 900, label: 'Desktop Web' },
  'wireframe': { width: 412, height: 915, label: 'Mobile Wireframe' },
};

const generatedElementSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: 'Clear layer name such as Header Card, Primary CTA, Title Text' },
    type: {
      type: Type.STRING,
      description: 'One of: rect, ellipse, text, line',
    },
    x: { type: Type.NUMBER, description: 'X coordinate relative to parent frame top-left (in px/dp)' },
    y: { type: Type.NUMBER, description: 'Y coordinate relative to parent frame top-left (in px/dp)' },
    width: { type: Type.NUMBER, description: 'Width in px/dp (>= 8)' },
    height: { type: Type.NUMBER, description: 'Height in px/dp (>= 2)' },
    fill: { type: Type.STRING, description: 'Hex fill color e.g. #1E293B or transparent' },
    stroke: { type: Type.STRING, description: 'Hex border color or transparent' },
    strokeWidth: { type: Type.NUMBER, description: 'Border width in px (0 if none)' },
    cornerRadius: { type: Type.NUMBER, description: 'Border radius in px (e.g. 12)' },
    opacity: { type: Type.NUMBER, description: 'Opacity from 0 to 1' },
    text: { type: Type.STRING, description: 'Visible text string when type is text' },
    fontSize: { type: Type.NUMBER, description: 'Font size in px when type is text (e.g. 14, 24)' },
    fontWeight: { type: Type.INTEGER, description: 'Font weight 400, 500, 600, or 700' },
    textColor: { type: Type.STRING, description: 'Hex text color when type is text' },
    textAlign: { type: Type.STRING, description: 'left, center, or right' },
  },
  required: ['name', 'type', 'x', 'y', 'width', 'height', 'fill'],
};

const generatedFrameSchema = {
  type: Type.OBJECT,
  properties: {
    frameName: { type: Type.STRING, description: 'Screen or frame title' },
    backgroundColor: { type: Type.STRING, description: 'Frame hex background color' },
    elements: {
      type: Type.ARRAY,
      items: generatedElementSchema,
      description: 'Ordered list of visual layers from back to front (max 28 elements for clean composition)',
    },
  },
  required: ['frameName', 'backgroundColor', 'elements'],
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/android-source', (_req, res) => {
  const androidDir = path.resolve(__dirname, 'android');
  const files = readDirRecursive(androidDir, androidDir);
  res.json({ files });
});

app.post('/api/ai/generate-ui', async (req, res) => {
  try {
    const { prompt, targetDevice = 'android-phone', mode = 'ui' } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const dims = DEVICE_DIMENSIONS[targetDevice] ?? DEVICE_DIMENSIONS['android-phone'];
    const ai = getGeminiClient();

    const styleInstruction =
      mode === 'wireframe'
        ? 'Design a clean low-fidelity structural wireframe using neutral grays (#F8FAFC, #E2E8F0, #CBD5E1, #64748B, #0F172A), crisp 1px borders, clear hierarchy, and realistic placeholder labels.'
        : 'Design a refined, high-contrast, modern production UI with cohesive color hierarchy, generous padding (16-24px margins), clear typographic scale, cards, buttons, icons/avatars represented cleanly with shapes, and real domain copy (no lorem ipsum). Ensure all coordinates fit cleanly inside the frame bounds.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate an editable UI layout for "${prompt}" targeting ${dims.label} (${dims.width}x${dims.height}).`,
      config: {
        systemInstruction: `You are a principal mobile and web UI/UX architect. Return a single JSON object matching the schema. ${styleInstruction} Frame bounds are width=${dims.width}, height=${dims.height}. Place background cards before foreground text labels in the elements array so text sits cleanly on top. Keep total elements between 10 and 24.`,
        responseMimeType: 'application/json',
        responseSchema: generatedFrameSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      width: dims.width,
      height: dims.height,
      deviceType: targetDevice,
      ...parsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate UI layout.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/screenshot-to-ui', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/png', targetWidth = 412, targetHeight = 915 } = req.body ?? {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Screenshot image data is required.' });
      return;
    }

    const ai = getGeminiClient();
    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          {
            text: `Reconstruct this UI screenshot into editable vector/UI layers scaled accurately into a ${targetWidth}x${targetHeight} frame. Preserve layout structure, cards, buttons, text content, colors, and rounded corners.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a UI reverse-engineering engine. Convert the uploaded UI screenshot into clean layered shapes (rect, ellipse, line) and text nodes inside the specified frame bounds. Output background shapes before foreground text.',
        responseMimeType: 'application/json',
        responseSchema: generatedFrameSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      width: targetWidth,
      height: targetHeight,
      ...parsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to convert screenshot to editable UI.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/critique', async (req, res) => {
  try {
    const { frameJson } = req.body ?? {};
    if (!frameJson) {
      res.status(400).json({ error: 'Frame data is required for critique.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Audit this UI frame JSON for WCAG contrast, Android touch target size (>= 48dp), typographic hierarchy, alignment, and visual clarity:\n${JSON.stringify(frameJson).slice(0, 14000)}`,
      config: {
        systemInstruction:
          'You are a senior accessibility and UI/UX design systems reviewer. Provide concrete, specific observations referencing actual element IDs and names from the frame JSON. Only propose fixPatch values that meaningfully improve contrast or touch target sizing.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            accessibilityIssues: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  elementId: { type: Type.STRING },
                  elementName: { type: Type.STRING },
                  severity: { type: Type.STRING, description: 'high, medium, or low' },
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  fixPatch: {
                    type: Type.OBJECT,
                    properties: {
                      fill: { type: Type.STRING },
                      textColor: { type: Type.STRING },
                      fontSize: { type: Type.NUMBER },
                      height: { type: Type.NUMBER },
                      width: { type: Type.NUMBER },
                    },
                  },
                },
                required: ['severity', 'title', 'detail'],
              },
            },
            layoutSuggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                },
                required: ['title', 'detail'],
              },
            },
            paletteSuggestion: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                colors: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['name', 'colors'],
            },
            typographySuggestion: {
              type: Type.OBJECT,
              properties: {
                headingFont: { type: Type.STRING },
                bodyFont: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['headingFont', 'bodyFont', 'rationale'],
            },
          },
          required: ['summary', 'accessibilityIssues', 'layoutSuggestions', 'paletteSuggestion', 'typographySuggestion'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to run AI design critique.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/palette-typography', async (req, res) => {
  try {
    const { prompt } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Design brief or theme prompt is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Recommend a cohesive 6-token color system and typography pairing for: "${prompt}".`,
      config: {
        systemInstruction:
          'Return accessible, production-grade hex color tokens and Google Fonts / Android font pairings with WCAG AA contrast.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            systemName: { type: Type.STRING },
            tokens: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  value: { type: Type.STRING },
                  role: { type: Type.STRING },
                },
                required: ['name', 'value', 'role'],
              },
            },
            headingFont: { type: Type.STRING },
            bodyFont: { type: Type.STRING },
            rationale: { type: Type.STRING },
          },
          required: ['systemName', 'tokens', 'headingFont', 'bodyFont', 'rationale'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate design tokens.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DESIGNOS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

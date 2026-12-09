import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { generateFallbackAssistantReply, CLINIC_INFO } from './src/utils/clinicLogic.ts';
import type { ClinicAiContext } from './src/types/clinic.ts';

dotenv.config();

function getConfiguredApiKey(): string {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw === 'your_api_key_here') {
    return '';
  }
  return raw;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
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

function buildClinicSystemInstruction(clinicContext?: Partial<ClinicAiContext>): string {
  const lines = [
    `You are the Somanath Medicore Assistant for ${CLINIC_INFO.name}, ${CLINIC_INFO.address} (Contact: ${CLINIC_INFO.phone}).`,
    'Currency is Indian Rupees (₹), time zone is Asia/Kolkata (IST), and dates must be formatted as DD-MM-YYYY.',
    'Be concise, practical, and helpful for clinic receptionists, doctors, pharmacists, and administrators.',
    'Include a brief clinical disclaimer if suggesting any prescription note drafts (final decisions rest with the treating physician).',
  ];

  if (clinicContext) {
    lines.push(
      `Current User: ${clinicContext.userName || 'Staff'} (${clinicContext.role || 'clinic'})`,
      `Clinic Snapshot: ${clinicContext.patientCount ?? 0} patients, ${clinicContext.queueCount ?? 0} in queue, ${clinicContext.pendingPrescriptionsCount ?? 0} pending prescriptions, ${clinicContext.totalMedicinesCount ?? 0} medicines in catalogue.`
    );
    if (clinicContext.lowStockMedicines && clinicContext.lowStockMedicines.length > 0) {
      lines.push(
        'Low-stock medicines: ' +
          clinicContext.lowStockMedicines
            .map((m) => `${m.name} (${m.stock} left, reorder ${m.reorderLevel})`)
            .join('; ')
      );
    }
    if (clinicContext.expiringBatches && clinicContext.expiringBatches.length > 0) {
      lines.push(
        'Batches expiring within 6 months or expired: ' +
          clinicContext.expiringBatches
            .map((b) => `${b.medicineName} #${b.batchNumber} exp ${b.expiry} (${b.qty} units)`)
            .join('; ')
      );
    }
  }

  return lines.join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Chat endpoint with Gemini API + automatic Somanath Medicore built-in fallback
  app.post('/api/gemini/chat', async (req, res) => {
    const { message, history = [], systemInstruction, clinicContext } = req.body || {};
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (!cleanMessage) {
      res.status(400).json({
        error: 'Message is required.',
        text: generateFallbackAssistantReply('', clinicContext),
        source: 'fallback',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.json({
        text: generateFallbackAssistantReply(cleanMessage, clinicContext),
        source: 'fallback',
        notice: 'Built-in Somanath Medicore Assistant active (no Gemini API key configured).',
      });
      return;
    }

    try {
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (h: any) =>
                h &&
                (h.role === 'user' || h.role === 'model') &&
                typeof h.text === 'string' &&
                h.text.trim().length > 0
            )
            .slice(-8)
            .map((h: any) => ({
              role: h.role,
              parts: [{ text: h.text.trim() }],
            }))
        : [];

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: safeHistory,
        config: {
          systemInstruction: systemInstruction || buildClinicSystemInstruction(clinicContext),
        },
      });

      const response = await chat.sendMessage({ message: cleanMessage });
      const replyText = (response.text || '').trim();

      if (!replyText) {
        res.json({
          text: generateFallbackAssistantReply(cleanMessage, clinicContext),
          source: 'fallback',
          notice: 'Received an empty AI response — answered with built-in Somanath Assistant.',
        });
        return;
      }

      res.json({ text: replyText, source: 'gemini' });
    } catch (error: any) {
      console.error('Gemini chat error (falling back to built-in assistant):', error?.message || error);
      res.json({
        text: generateFallbackAssistantReply(cleanMessage, clinicContext),
        source: 'fallback',
        notice: 'Gemini API request could not complete — answered with built-in Somanath Assistant.',
      });
    }
  });

  app.post('/api/gemini/tts', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini TTS requires a configured GEMINI_API_KEY.' });
      return;
    }
    try {
      const { text, voiceName = 'Kore' } = req.body || {};
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text || 'Welcome to Somanath Medicore.',
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('No audio generated');
      }
      res.json({ audio: base64Audio });
    } catch (error: any) {
      console.error('TTS error:', error?.message || error);
      res.status(500).json({ error: error.message || 'TTS generation failed' });
    }
  });

  app.post('/api/gemini/image', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Poster generation requires a configured GEMINI_API_KEY in server secrets.' });
      return;
    }
    try {
      const { prompt, imageSize = '1K', aspectRatio = '1:1', highQuality = false } = req.body || {};
      const modelName = highQuality ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image';

      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio || '1:1',
            imageSize: imageSize || '1K',
          },
        },
      });

      let imageUrl = '';
      let textResponse = '';
      if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData) {
            imageUrl = `data:image/png;base64,${part.inlineData.data}`;
          } else if (part.text) {
            textResponse += part.text;
          }
        }
      }
      res.json({ imageUrl, text: textResponse });
    } catch (error: any) {
      console.error('Image gen error:', error?.message || error);
      res.status(500).json({ error: error.message || 'Image generation failed' });
    }
  });

  app.post('/api/gemini/maps', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Maps grounding requires a configured GEMINI_API_KEY.' });
      return;
    }
    try {
      const { query, latitude = 13.0123, longitude = 77.7456 } = req.body || {};
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query || 'Pharmacies and hospitals near Kannamangala Bengaluru',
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

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      res.json({
        text: response.text,
        chunks,
      });
    } catch (error: any) {
      console.error('Maps grounding error:', error?.message || error);
      res.status(500).json({ error: error.message || 'Maps grounding failed' });
    }
  });

  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Somanath Medicore server running on http://localhost:${port}`);
  });
}

startServer();

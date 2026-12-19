import fs from "fs";
import express from "express";
import cors from "cors";
import { pipeline, env } from "@xenova/transformers";

env.allowLocalModels = false;
env.useBrowserCache = false;
env.useFSCache = true;
env.cacheDir = "./.cache";

const app = express();
app.use(cors());
app.use(express.json());

const TTS_URL = process.env.TTS_URL || "http://localhost:5000";
const knowledgeBase = JSON.parse(fs.readFileSync("./knowledge.json", "utf-8"));

let translator = null;
let embedder = null;
let generator = null;
let docEmbeddings = [];

function cosineSimilarity(vecA, vecB) {
  let dot = 0;
  for (let i = 0; i < vecA.length; i++) dot += vecA[i] * vecB[i];
  return dot;
}

async function initModels() {
  console.log("1/3 Carregando tradutor leve (opus-mt-en-ROMANCE)...");
  translator = await pipeline("translation", "Xenova/opus-mt-en-ROMANCE");

  console.log("2/3 Carregando modelo de embeddings (all-MiniLM-L6-v2)...");
  embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");

  console.log("3/3 Carregando gerador RAG leve (LaMini-Flan-T5-77M)...");
  generator = await pipeline("text2text-generation", "Xenova/LaMini-Flan-T5-77M");

  for (const doc of knowledgeBase) {
    const out = await embedder(`${doc.title}: ${doc.content} ${doc.content_en}`, {
      pooling: "mean",
      normalize: true,
    });
    docEmbeddings.push({ ...doc, embedding: Array.from(out.data) });
  }
  console.log("Modelos Node.js e base vetorial RAG prontos!");
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", docsIndexed: docEmbeddings.length });
});

// 1. Rota de Tradução (Inglês -> Português com Opus-MT)
app.post("/api/translate", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "Texto obrigatório." });

    const result = await translator(`>>pt<< ${text}`);
    res.json({ translatedText: result[0].translation_text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Rota de Síntese de Voz (Integração com Flask)
app.post("/api/tts", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "Texto obrigatório." });

    const response = await fetch(`${TTS_URL}/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: `Erro no serviço TTS: ${errText}` });
    }

    const arrayBuffer = await response.arrayBuffer();
    res.set("Content-Type", "audio/wav");
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Rota RAG (Consulta à Base de Conhecimento)
app.post("/api/rag", async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: "Pergunta obrigatória." });

    const qOut = await embedder(question, { pooling: "mean", normalize: true });
    const qVec = Array.from(qOut.data);

    const ranked = docEmbeddings
      .map((doc) => ({
        id: doc.id,
        title: doc.title,
        content: doc.content,
        content_en: doc.content_en,
        score: cosineSimilarity(qVec, doc.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    const topDoc = ranked[0];
    const prompt = `Extract the main technical explanation from the context in one clear sentence:\nContext: ${topDoc.content_en}\nExplanation:`;

    const genOut = await generator(prompt, { max_new_tokens: 100 });
    const rawAnswer = genOut[0].generated_text;
    const translated = await translator(`>>pt<< ${rawAnswer}`);

    res.json({
      answer: translated[0].translation_text,
      sources: ranked.map(({ id, title, content, score }) => ({
        id,
        title,
        content,
        similarity: Number(score.toFixed(3)),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

initModels().then(() => {
  app.listen(3001, () => console.log("Backend rodando em http://localhost:3001"));
});
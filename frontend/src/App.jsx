import { useState, useRef } from "react";

const API_URL = "http://localhost:3001/api";

export default function App() {
  const [imageUrl, setImageUrl] = useState(null);
  const [captionEn, setCaptionEn] = useState("");
  const [captionPt, setCaptionPt] = useState("");
  const [audioUrl, setAudioUrl] = useState(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const [question, setQuestion] = useState("");
  const [ragResult, setRagResult] = useState(null);
  const [ragLoading, setRagLoading] = useState(false);

  const captionerRef = useRef(null);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageUrl(URL.createObjectURL(file));
    setCaptionEn("");
    setCaptionPt("");
    setAudioUrl(null);
  };

  const runMultimodalPipeline = async () => {
    if (!imageUrl) return;
    setLoading(true);
    setAudioUrl(null);

    try {
      // 1. Image-to-Text no navegador (Transformers.js)
      setStatus("1/3 Carregando e gerando legenda no navegador (ViT-GPT2)...");
      if (!captionerRef.current) {
        const { pipeline, env } = await import(
          /* @vite-ignore */
          "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2"
        );
        env.allowLocalModels = false;
        captionerRef.current = await pipeline(
          "image-to-text",
          "Xenova/vit-gpt2-image-captioning"
        );
      }
      const capOut = await captionerRef.current(imageUrl);
      const generatedEn = capOut[0].generated_text;
      setCaptionEn(generatedEn);

      // 2. Tradução no Node.js (NLLB-200)
      setStatus("2/3 Traduzindo legenda no backend Node.js...");
      const transRes = await fetch(`${API_URL}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: generatedEn }),
      });
      const transData = await transRes.json();
      if (!transRes.ok) throw new Error(transData.error);
      setCaptionPt(transData.translatedText);

      // 3. Síntese de Voz no Flask (MMS-TTS)
      setStatus("3/3 Sintetizando áudio no serviço Python/Flask...");
      const ttsRes = await fetch(`${API_URL}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: transData.translatedText }),
      });
      if (!ttsRes.ok) throw new Error("Falha ao gerar áudio.");
      const audioBlob = await ttsRes.blob();
      setAudioUrl(URL.createObjectURL(audioBlob));

      setStatus("Pipeline multimodal concluído!");
    } catch (err) {
      setStatus(`Erro: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleAskRag = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    setRagLoading(true);
    try {
      const res = await fetch(`${API_URL}/rag`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setRagResult(data);
    } catch (err) {
      setRagResult({ answer: `Erro: ${err.message}`, sources: [] });
    } finally {
      setRagLoading(false);
    }
  };

  const cardStyle = {
    background: "#111827",
    border: "1px solid #1E293B",
    borderRadius: "12px",
    padding: "20px",
    marginBottom: "20px",
  };

  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "24px" }}>
      <header style={{ borderBottom: "1px solid #1E293B", paddingBottom: "16px", marginBottom: "24px" }}>
        <h1 style={{ margin: 0, color: "#22D3EE" }}>Multimodal AI Studio</h1>
        <p style={{ margin: "6px 0 0", color: "#94A3B8" }}>
          Visão Computacional (Browser) • Tradução (Node.js) • Síntese de Voz (Flask) • RAG Local
        </p>
      </header>

      {/* Pipeline Multimodal */}
      <section style={cardStyle}>
        <h2 style={{ marginTop: 0, color: "#FF6D04" }}>1. Pipeline Imagem → Legenda → Tradução → Áudio</h2>
        <input type="file" accept="image/*" onChange={handleImageUpload} />

        {imageUrl && (
          <div style={{ marginTop: "16px" }}>
            <img
              src={imageUrl}
              alt="Preview"
              style={{ maxHeight: "240px", borderRadius: "8px", display: "block", marginBottom: "12px" }}
            />
            <button
              onClick={runMultimodalPipeline}
              disabled={loading}
              style={{
                background: "#22D3EE",
                color: "#0A101F",
                fontWeight: "bold",
                border: "none",
                padding: "10px 18px",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              {loading ? "Processando..." : "Processar Conteúdo Multimodal"}
            </button>
          </div>
        )}

        {status && <p style={{ color: "#38BDF8", marginTop: "12px" }}>{status}</p>}

        {captionEn && (
          <div style={{ marginTop: "14px", background: "#0A101F", padding: "12px", borderRadius: "8px" }}>
            <strong>Legenda Original (EN - Transformers.js):</strong>
            <p style={{ margin: "4px 0 0" }}>{captionEn}</p>
          </div>
        )}

        {captionPt && (
          <div style={{ marginTop: "10px", background: "#0A101F", padding: "12px", borderRadius: "8px" }}>
            <strong>Tradução (PT - Node.js Opus-MT):</strong>
            <p style={{ margin: "4px 0 0" }}>{captionPt}</p>
          </div>
        )}

        {audioUrl && (
          <div style={{ marginTop: "12px" }}>
            <strong>Áudio Sintetizado (PT - Python/Flask MMS-TTS):</strong>
            <audio controls src={audioUrl} style={{ display: "block", width: "100%", marginTop: "6px" }} />
          </div>
        )}
      </section>

      {/* Consulta RAG */}
      <section style={cardStyle}>
        <h2 style={{ marginTop: 0, color: "#FF6D04" }}>2. Consulta Inteligente à Base de Conhecimento (RAG)</h2>
        <form onSubmit={handleAskRag} style={{ display: "flex", gap: "10px" }}>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ex: Como funciona a otimização sem GPU ou o RAG?"
            style={{
              flex: 1,
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #334155",
              background: "#0A101F",
              color: "#F8FAFC",
            }}
          />
          <button
            type="submit"
            disabled={ragLoading}
            style={{
              background: "#FF6D04",
              color: "#FFFFFF",
              fontWeight: "bold",
              border: "none",
              padding: "10px 18px",
              borderRadius: "8px",
              cursor: "pointer",
            }}
          >
            {ragLoading ? "Buscando..." : "Consultar"}
          </button>
        </form>

        {ragResult && (
          <div style={{ marginTop: "14px", background: "#0A101F", padding: "14px", borderRadius: "8px" }}>
            <strong>Resposta Contextualizada:</strong>
            <p style={{ margin: "6px 0 12px" }}>{ragResult.answer}</p>
            <small style={{ color: "#94A3B8" }}>
              Fontes recuperadas:{" "}
              {ragResult.sources?.map((s) => `${s.title} (score: ${s.similarity})`).join(" | ")}
            </small>
          </div>
        )}
      </section>
    </div>
  );
}
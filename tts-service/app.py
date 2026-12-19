import io
import numpy as np
import scipy.io.wavfile
import torch
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS
from transformers import AutoTokenizer, VitsModel

app = Flask(__name__)
CORS(app)

MODEL_NAME = "facebook/mms-tts-por"
print(f"Carregando modelo TTS: {MODEL_NAME}...")
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
model = VitsModel.from_pretrained(MODEL_NAME)
model.eval()
print("Modelo TTS pronto!")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "model": MODEL_NAME})


@app.route("/synthesize", methods=["POST"])
def synthesize():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()

    if not text:
        return jsonify({"error": "Texto vazio para síntese."}), 400

    try:
        inputs = tokenizer(text, return_tensors="pt")
        with torch.no_grad():
            waveform = model(**inputs).waveform

        audio_np = waveform.squeeze().cpu().numpy()
        audio_int16 = (audio_np * 32767).clip(-32768, 32767).astype(np.int16)

        buffer = io.BytesIO()
        scipy.io.wavfile.write(
            buffer, rate=model.config.sampling_rate, data=audio_int16
        )
        buffer.seek(0)

        return send_file(
            buffer,
            mimetype="audio/wav",
            as_attachment=False,
            download_name="output.wav",
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
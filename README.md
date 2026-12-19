# Multimodal AI Studio

Plataforma web inteligente de geração, tradução e síntese de conteúdo multimodal com recuperação de conhecimento local (RAG), desenvolvida com foco em acessibilidade digital e execução em computadores convencionais sem GPU.

## 1. Descrição do Problema e da Solução

Conteúdos digitais em ambientes educacionais frequentemente carecem de audiodescrição, tradução acessível e conversão para fala. Além disso, soluções baseadas exclusivamente em APIs proprietárias geram custos contínuos, dependem de conectividade constante e limitam a privacidade dos dados.

O **Multimodal AI Studio** resolve esse desafio integrando modelos públicos de Inteligência Artificial executados localmente em uma arquitetura desacoplada de microsserviços. A plataforma permite:
1. Enviar uma imagem e gerar automaticamente sua descrição visual no navegador;
2. Traduzir a legenda gerada do inglês para o português;
3. Sintetizar a tradução em arquivo de áudio `.wav` reproduzível diretamente na interface;
4. Consultar uma base de conhecimento educacional própria por meio de busca semântica vetorial e geração contextualizada (**RAG**).

---

## 2. Arquitetura da Aplicação

A solução segue uma arquitetura distribuída em três serviços independentes orquestrados via Docker Compose:

```text
┌───────────────────────────────────────────────────────────────────┐
│                 Frontend — React + Vite (Porta 5173)              │
│  • Upload de imagem, exibição de resultados e player de áudio     │
│  • Image-to-Text local no navegador via Transformers.js (ViT-GPT2)│
└───────────────────────────────┬───────────────────────────────────┘
                                │ HTTP / REST (JSON)
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│               Backend — Node.js + Express (Porta 3001)            │
│  • Tradução EN → PT via Transformers.js (Opus-MT-en-ROMANCE)      │
│  • Pipeline RAG local (all-MiniLM-L6-v2 + LaMini-Flan-T5-77M)     │
│  • Gateway de comunicação com o microsserviço de áudio            │
└───────────────────────────────┬───────────────────────────────────┘
                                │ HTTP / REST (JSON → WAV)
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│            Serviço TTS — Python + Flask (Porta 5000)              │
│  • Síntese de fala em português via Hugging Face (MMS-TTS-POR)    │
└───────────────────────────────────────────────────────────────────┘
```
Papel dos Componentes
Frontend (frontend/): Interface responsiva em React responsável pela experiência do usuário e pela execução client-side do modelo de visão computacional via WebAssembly/ONNX Runtime Web.

Backend (backend/): API REST em Node.js responsável pela tradução neural, indexação vetorial em memória, busca por similaridade de cosseno, geração de respostas via RAG e ponte com o serviço de áudio.

Serviço de Áudio (tts-service/): Microsserviço especializado em Python/Flask que recebe textos em português e retorna fluxos de áudio WAV sintetizados em CPU.

## 3. Modelos Públicos Utilizados

| Etapa | Modelo Público | Arquitetura / Tamanho | Onde Executa | Fonte (Hugging Face) |
| :--- | :--- | :--- | :--- | :--- |
| **Image-to-Text** | `Xenova/vit-gpt2-image-captioning` | Vision Encoder-Decoder (ONNX quantizado) | Navegador (Frontend) | https://huggingface.co/Xenova/vit-gpt2-image-captioning |
| **Tradução** | `Xenova/opus-mt-en-ROMANCE` | MarianMT (~77 MB ONNX) | Node.js (Backend) | https://huggingface.co/Xenova/opus-mt-en-ROMANCE |
| **Embeddings (RAG)** | `Xenova/all-MiniLM-L6-v2` | Sentence Transformer 384d (~23 MB) | Node.js (Backend) | https://huggingface.co/Xenova/all-MiniLM-L6-v2 |
| **Geração (RAG)** | `Xenova/LaMini-Flan-T5-77M` | Encoder-Decoder T5 (~80 MB) | Node.js (Backend) | https://huggingface.co/Xenova/LaMini-Flan-T5-77M |
| **Text-to-Speech** | `facebook/mms-tts-por` | VITS (~145 MB PyTorch) | Python/Flask (TTS) | https://huggingface.co/facebook/mms-tts-por |

## 4. Tecnologias, Bibliotecas e Ferramentas
Frontend: React 18, Vite 5, @xenova/transformers (Transformers.js).

Backend: Node.js 20+, Express 4, CORS, @xenova/transformers (ONNX Runtime).

Serviço TTS: Python 3.11+, Flask 3, Flask-CORS, Hugging Face transformers, PyTorch (CPU), SciPy, NumPy.

Infraestrutura e DevOps: Docker, Docker Compose, Git/GitHub.

## 5. Instalação, Configuração e Execução
Pré-requisitos
Node.js 20+ e npm

Python 3.10+ (ou 3.11+)

Docker e Docker Compose (opcional, para execução em containers)

Opção A — Execução Local (3 Terminais)
1. Serviço de Áudio (Python/Flask - Porta 5000):
```
cd tts-service
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate
pip install --extra-index-url [https://download.pytorch.org/whl/cpu](https://download.pytorch.org/whl/cpu) -r requirements.txt
python app.py
```
2. Backend de Tradução e RAG (Node.js - Porta 3001):
```
cd backend
npm install
npm start
```
3. Frontend Web (React/Vite - Porta 5173):
```
cd frontend
npm install
npm run dev
```
Opção B — Execução via Docker Compose
Na raiz do projeto (multimodal-ai-studio/), execute:
```
docker compose up --build
```

Após a inicialização dos containers, acesse http://localhost:5173.

## 6. Exemplos de Entradas e Saídas
Exemplo 1 — Pipeline Multimodal (Imagem → Legenda → Tradução → Áudio)
Entrada: Imagem `galinha.jpg` (ave marrom em gramado verde).

Saída Image-to-Text (EN):
```
"a red and white chicken is standing on a green field"
```
Saída Tradução (PT):
```
"um frango vermelho e branco está de pé em um campo verde"
```
Saída Text-to-Speech (PT):
```
Arquivo de áudio output.wav (4 segundos, 16 kHz) narrando a frase traduzida em português.
````
Exemplo 2 — Consulta Inteligente à Base de Conhecimento (RAG)
Entrada (Pergunta): ```"Como funciona a otimização sem GPU"```

Documentos Recuperados: 
```
Otimização sem GPU e Containerização (score: 0.542) e Acessibilidade Digital e Audiodescrição (score: 0.263)
```
Saída Contextualizada:
```
"A principal explicação técnica é que os modelos usam a quantização ONNX de 8 bits e uma arquitetura de microsserviços desacoplados orquestrada por Docker Compose."
```
## 7. Evidências de Funcionamento

A captura de tela abaixo demonstra a execução completa dos dois módulos da plataforma em ambiente local: o processamento multimodal da imagem (`galinha.jpg`) com geração de legenda, tradução e síntese de áudio em português, seguido pela consulta contextualizada via RAG:

<img width="1233" height="1196" alt="image" src="https://github.com/user-attachments/assets/a2976ead-23a0-46f4-9284-a4fc4fd08856" />

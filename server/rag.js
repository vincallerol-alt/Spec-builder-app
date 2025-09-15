import { GoogleGenerativeAI } from '@google/generative-ai'

// Simple paragraph/heading chunker with max token-ish length control
export function chunkSpec(markdown, maxLen = 1200) {
  if (!markdown) return [];
  const lines = markdown.split('\n');
  const chunks = [];
  let buf = [];
  let len = 0;
  const flush = () => {
    if (buf.length) {
      chunks.push(buf.join('\n').trim());
      buf = [];
      len = 0;
    }
  };
  for (const line of lines) {
    const addLen = line.length + 1;
    if (/^#{1,6}\s/.test(line) && len > 0) {
      flush();
    }
    if (len + addLen > maxLen) flush();
    buf.push(line);
    len += addLen;
  }
  flush();
  return chunks.filter(Boolean);
}

// Simple embedding via Gemini text-embedding model
export async function embedTextsGemini(genAI, texts) {
  if (!texts.length) return [];
  const embeddingModel = genAI.getGenerativeModel({ model: 'text-embedding-004' });
  const vectors = [];
  for (const t of texts) {
    try {
      const r = await embeddingModel.embedContent(t);
      const vec = r?.embedding?.values || r?.data?.[0]?.embedding || [];
      vectors.push(vec);
    } catch (e) {
      console.warn('Gemini embedding failed for a chunk:', e?.message || e);
      vectors.push([]);
    }
  }
  return vectors;
}

function cosineSim(a, b) {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-10);
}

export async function buildRagContextGemini({ genAI, spec, versions = [], prompt, topK = 8 }) {
  // Build corpus: current spec chunks + prior versions chunks
  const corpus = [];
  const addDoc = (text, meta) => {
    const chunks = chunkSpec(text);
    for (const c of chunks) corpus.push({ text: c, meta });
  };
  if (spec) addDoc(spec, { type: 'current' });
  for (const v of versions) {
    if (v && v.content) addDoc(v.content, { type: 'version', id: v.id });
  }

  // Short-circuit if tiny corpus
  if (corpus.length === 0) return '';

  const texts = corpus.map((c) => c.text);
  const embeddings = await embedTextsGemini(genAI, texts);
  const qEmbeddingArr = await embedTextsGemini(genAI, [prompt || 'spec modification']);
  const qEmbedding = qEmbeddingArr[0];

  // Similarity rank
  const scored = embeddings.map((vec, i) => ({ i, score: cosineSim(vec, qEmbedding) }));
  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, Math.min(topK, scored.length));
  const context = picked.map(({ i, score }, idx) => `<!-- ctx#${idx + 1} s=${score.toFixed(3)} -->\n${texts[i]}`).join('\n\n---\n\n');
  return context;
}

export async function proposeEditedSpecGemini({ genAI, spec, versions, prompt, modelName = 'gemini-2.5-flash' }) {
  const context = await buildRagContextGemini({ genAI, spec, versions, prompt });
  const model = genAI.getGenerativeModel({ model: modelName });
  const sys = `Tu es un expert en spécifications produit/technique. Tâche: Mettre à jour la spécification fournie en Markdown français de haute qualité.\n- Intègre la demande de l'utilisateur.\n- Préserve la structure globale et améliore la clarté.\n- Conserve la numérotation/IDs.\n- Rends uniquement le Markdown complet mis à jour.`;
  const user = `Demande utilisateur:\n${prompt}\n\nSpécification actuelle (à éditer):\n\n<<<SPEC_START>>>\n${spec}\n<<<SPEC_END>>>\n\nExtraits de contexte (versions précédentes et sections liées):\n\n<<<CONTEXT_START>>>\n${context}\n<<<CONTEXT_END>>>`;
  let text = '';
  try {
    const resp = await model.generateContent({
      contents: [
        { role: 'user', parts: [{ text: sys + '\n\n' + user }] },
      ],
      generationConfig: { temperature: 0.2 },
    });
    text = resp.response?.text?.() || '';
  } catch (e) {
    console.error('Gemini proposeEditedSpec error:', e?.message || e);
    throw e;
  }
  return text;
}

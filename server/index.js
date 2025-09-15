import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { proposeEditedSpecGemini } from './rag.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '2mb' }))
// Simple request logger
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`)
  next()
})

const PORT = process.env.PORT || 8787

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.post('/api/edit-spec', async (req, res) => {
  try {
    const { spec, versions, prompt } = req.body || {}
    if (!spec || !prompt) {
      return res.status(400).json({ error: 'spec and prompt are required' })
    }
    const apiKey = process.env.GOOGLE_API_KEY
    if (!apiKey) return res.status(500).json({ error: 'GOOGLE_API_KEY not set' })
    const genAI = new GoogleGenerativeAI(apiKey)
    let updated = ''
    try {
      updated = await proposeEditedSpecGemini({ genAI, spec, versions: versions || [], prompt })
    } catch (e) {
      console.error('Gemini edit-spec failure:', e)
      return res.status(502).json({ error: 'gemini_edit_failed', details: String(e?.message || e) })
    }
    res.json({ updated })
  } catch (err) {
    console.error('edit-spec error', err)
    res.status(500).json({ error: 'internal_error', details: String(err.message || err) })
  }
})

// Create a generation endpoint based on high-level requirement using Gemini
app.post('/api/generate-spec', async (req, res) => {
  try {
    const { description, deepResearch } = req.body || {}
    if (!description) return res.status(400).json({ error: 'description is required' })
    const apiKey = process.env.GOOGLE_API_KEY
    if (!apiKey) return res.status(500).json({ error: 'GOOGLE_API_KEY not set' })
    const genAI = new GoogleGenerativeAI(apiKey)

    const modelCandidates = [
      deepResearch ? 'gemini-2.5-flash' : 'gemini-2.5-flash',
      'gemini-1.5-flash',
    ]
    let updated = ''
    let lastErr = null
    let chosenModel = null
    const userPrompt = `Tu es un expert en spécifications produit et technique. Génère une spécification complète en Markdown, en français, structurée comme suit: \n\n- Contexte et objectifs\n- Périmètre (inclus/exclus)\n- Personas\n- Fonctionnalités (IDs, règles métier)\n- Interfaces/APIs\n- Exigences techniques (architecture, non-fonctionnel)\n- Schéma d'architecture (description textuelle et un bloc de diagramme Mermaid si pertinent)\n\nExigence de haut niveau: ${description}\n\nRéponds uniquement avec le Markdown final. N'enveloppe pas la réponse dans des balises \`\`\`.`
    for (const name of modelCandidates) {
      try {
        const model = genAI.getGenerativeModel({ model: name })
        const resp = await model.generateContent(userPrompt)
        updated = resp.response?.text?.() || ''
        if (updated) { chosenModel = name; break }
      } catch (e) {
        lastErr = e
        console.warn(`Gemini model ${name} failed:`, e?.message || e)
      }
    }
    if (!updated) {
      const msg = lastErr?.message || 'No response from Gemini'
      return res.status(502).json({ error: 'gemini_generate_failed', details: msg })
    }
    console.log(`Gemini generate using ${chosenModel}, output length=${updated.length}`)
    res.json({ updated, model: chosenModel })
  } catch (err) {
    console.error('generate-spec error', err)
    res.status(500).json({ error: 'internal_error', details: String(err.message || err) })
  }
})

app.listen(PORT, () => {
  console.log(`AI server listening on http://localhost:${PORT}`)
})

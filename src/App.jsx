import React, { useEffect, useRef, useState } from 'react'
import showdown from 'showdown'
import mermaid from 'mermaid'
import html2pdf from 'html2pdf.js'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8787';

const initialProjectDescription = "";

const generateDetailedMarkdownFromTemplate = (description) => {
  const projectName = "Votre Projet";
  return `
# Spécification Technique et Fonctionnelle : ${projectName}

## 1. Contexte et Objectifs

### 1.1. Contexte
${description || "[Décrire le contexte métier, les enjeux et la valeur attendue]"}

### 1.2. Objectifs Principaux
- [Objectif 1 à définir]
- [Objectif 2 à définir]
- [Objectif 3 à définir]

### 1.3. Périmètre
#### Inclus
 - [Fonctionnalité incluse 1]
 - [Fonctionnalité incluse 2]
 - [Fonctionnalité incluse 3]

#### Exclus
 - [Hors périmètre 1]
 - [Hors périmètre 2]

## 2. Utilisateurs et Parties Prenantes

### 2.1. Personas
-   **[Persona 1] :** [Description et besoins]
-   **[Persona 2] :** [Description et besoins]

## 3. Description Fonctionnelle

### 3.1. Fonctionnalités
 -   **ID: F1 - [Nom de la fonctionnalité]**
     -   **Description:** [Décrire la fonctionnalité]
     -   **Règles Métier:**
         -   [Règle 1]
         -   [Règle 2]
 -   **ID: F2 - [Nom de la fonctionnalité]**
     -   **Description:** [Décrire la fonctionnalité]
     -   **Règles Métier:**
         -   [Règle 1]
         -   [Règle 2]

### 3.2. Interfaces / APIs
-   [Lister les ressources et endpoints d'API prévus, avec les méthodes, statuts et schémas de réponse]

## 4. Exigences Techniques

### 4.1. Architecture Applicative
-   **Frontend:** [Stack Frontend et architecture] 
-   **Backend:** [Stack Backend et architecture (monolithique/microservices, etc.)]
-   **Bases de données:** [Choix et justification]
-   **Intégrations Externes:** [APIs / services externes, à définir]

### 4.2. Contraintes Non-Fonctionnelles
-   **Performance:** [Critères et objectifs de performance]
-   **Scalabilité:** [Objectifs de capacité et stratégie de montée en charge]
-   **Sécurité:** [Exigences de sécurité et conformité]
-   **Observabilité:** [Journaux, métriques, traçabilité, alerting]

### 4.3. Schéma d'Architecture
[Insérer un schéma d'architecture (C4, etc.)]
`;
};

export default function App() {
  const [projectDescription, setProjectDescription] = useState(initialProjectDescription);
  const [specification, setSpecification] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [versions, setVersions] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [tableOfContents, setTableOfContents] = useState([]);
  const showdownConverter = useRef(null);
  const editorRef = useRef(null);
  const previewRef = useRef(null);
  const headingIdCounts = useRef({});

  useEffect(() => {
    showdownConverter.current = new showdown.Converter({ tables: true, strikethrough: true, tasklists: true, smoothLivePreview: true, ghCompatibleHeaderId: true });
    showdownConverter.current.setOption('simpleLineBreaks', true);
    // Mermaid init
    try { mermaid.initialize({ startOnLoad: false, securityLevel: 'loose', theme: 'neutral' }); } catch {}
  }, []);

  const createSlug = (text) => {
    if (!text) return '';
    const a = 'àáâäæãåāăąçćčđďèéêëēėęěğǵḧîïíīįìłḿñńǹňôöòóœøōõőṕŕřßśšşșťțûüùúūǘůűųẃẍÿýžźż·/_,:;'
    const b = 'aaaaaaaaaacccddeeeeeeeegghiiiiiilmnnnnoooooooooprrsssssttuuuuuuuuuwxyyzzz------'
    const p = new RegExp(a.split('').join('|'), 'g')

    return text.toString().toLowerCase()
      .replace(p, c => b.charAt(a.indexOf(c)))
      .replace(/\s+/g, '-')
      .replace(/[^\w\-]+/g, '')
      .replace(/\-\-+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '');
  };

  const getHtmlFromMarkdown = (markdown) => {
    try {
      if (!markdown) {
        return '<p>Entrez une exigence et cliquez sur "Lancer la Génération" pour commencer.</p>';
      }
      // Lazy init converter to avoid any timing issues
      if (!showdownConverter.current) {
        showdownConverter.current = new showdown.Converter({ tables: true, strikethrough: true, tasklists: true, smoothLivePreview: true, ghCompatibleHeaderId: true });
        showdownConverter.current.setOption('simpleLineBreaks', true);
      }
      const html = showdownConverter.current.makeHtml(markdown);
      // add ids to headings for table of contents scrolling
      const temp = document.createElement('div');
      temp.innerHTML = html;
      // Reset counts for uniqueness per render
      headingIdCounts.current = {};
      temp.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((el) => {
        const base = createSlug(el.textContent || '');
        const n = (headingIdCounts.current[base] || 0) + 1;
        headingIdCounts.current[base] = n;
        const uniqueId = n > 1 ? `${base}-${n}` : base;
        el.id = uniqueId;
      });

      // Mermaid: render code blocks tagged as mermaid
      const codeBlocks = temp.querySelectorAll('pre code');
      codeBlocks.forEach((codeEl) => {
        const isMermaid = (codeEl.className || '').includes('language-mermaid') || /^\s*graph|^\s*sequenceDiagram|^\s*classDiagram/m.test(codeEl.textContent || '');
        if (isMermaid) {
          const graphDef = codeEl.textContent || '';
          const wrapper = document.createElement('div');
          wrapper.className = 'mermaid';
          wrapper.textContent = graphDef;
          const pre = codeEl.closest('pre');
          if (pre && pre.parentNode) pre.parentNode.replaceChild(wrapper, pre);
        }
      });

      try { mermaid.init(undefined, temp.querySelectorAll('.mermaid')); } catch {}
      return temp.innerHTML;
    } catch (e) {
      console.error('Markdown preview error:', e);
      return '<p class="text-red-600">Erreur d\'aperçu Markdown.</p>';
    }
  };

  // Remove surrounding triple backticks (``` or ```markdown) that some LLMs add
  const stripCodeFences = (text) => {
    if (!text) return text;
    const fenceRegex = /^```[a-zA-Z0-9-]*\s*\n([\s\S]*?)\n```\s*$/;
    const m = text.match(fenceRegex);
    if (m && m[1]) return m[1];
    return text;
  };

  const generateTableOfContents = (markdown) => {
    if (!markdown) {
      setTableOfContents([]);
      return;
    }
      const headings = [];
    const lines = markdown.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('#')) {
        const levelMatch = line.match(/^#+/);
        if (levelMatch) {
          const level = levelMatch[0].length;
          const text = line.substring(level).trim();
          if (text) {
            const base = createSlug(text);
            const count = (headingIdCounts.current[base] || 0) + 1;
            headingIdCounts.current[base] = count;
            const id = count > 1 ? `${base}-${count}` : base;
            headings.push({ level, text, id, line: i });
          }
        }
      }
    }
    setTableOfContents(headings);
  };

  const handleGenerateSpec = async () => {
    if (!projectDescription.trim()) return;
    setIsLoading(true);
    try {
  const res = await fetch(`${API_BASE}/api/generate-spec`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: projectDescription, deepResearch: true }),
      });
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const data = await res.json();
  const newSpec = stripCodeFences(data.updated || '');
      setSpecification(newSpec);
      const newVersion = { id: 1, timestamp: new Date(), content: newSpec };
      setVersions([newVersion]);
      setActiveVersion(newVersion.id);
      generateTableOfContents(newSpec);
    } catch (err) {
      console.error('Gemini generation failed', err);
      try {
        const resp = await fetch(`${API_BASE}/api/health`);
        console.log('Healthcheck:', await resp.json());
      } catch {}
      alert("Échec de la génération via Gemini. Vérifiez les logs serveur (terminal) pour le détail et que GOOGLE_API_KEY est défini.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAiEdit = async () => {
    if (!aiPrompt.trim() || !specification) return;
    setIsLoading(true);
    try {
  const res = await fetch(`${API_BASE}/api/edit-spec`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spec: specification,
          versions: versions.map(v => ({ id: v.id, content: v.content })),
          prompt: aiPrompt,
        }),
      });
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const data = await res.json();
  const editedSpec = stripCodeFences(data.updated || specification);
      setSpecification(editedSpec);
      const newVersion = { id: (versions[versions.length - 1]?.id || 0) + 1, timestamp: new Date(), content: editedSpec };
      setVersions(prev => [...prev, newVersion]);
      setActiveVersion(newVersion.id);
      generateTableOfContents(editedSpec);
      setAiPrompt('');
    } catch (err) {
      console.error('AI edit failed', err);
      try {
        const resp = await fetch(`${API_BASE}/api/health`);
        console.log('Healthcheck:', await resp.json());
      } catch {}
      alert("Échec de la modification via l'IA. Vérifiez les logs serveur et la clé API.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSpecChange = (e) => {
    const newContent = e.target.value;
    setSpecification(newContent);
    generateTableOfContents(newContent);
    if (activeVersion !== null) {
      setVersions(versions.map(v => v.id === activeVersion ? { ...v, content: newContent, timestamp: new Date() } : v));
    }
  };

  const handleVersionChange = (versionId) => {
    const version = versions.find(v => v.id === versionId);
    if (version) {
      setActiveVersion(version.id);
      setSpecification(version.content);
      generateTableOfContents(version.content);
    }
  };

  const handleExport = (format) => {
    if (format === 'md') {
      const blob = new Blob([specification], { type: 'text/markdown;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'specification.md';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (format === 'pdf') {
      // For PDF, rebuild DOM, render mermaid to inline SVG before html2pdf
      const htmlContent = getHtmlFromMarkdown(specification);
      const element = document.createElement('div');
      element.innerHTML = `<div class="prose max-w-none p-4">${htmlContent}</div>`;
      try { mermaid.init(undefined, element.querySelectorAll('.mermaid')); } catch {}
      html2pdf().from(element).set({
        margin: [0.5, 0.4, 0.7, 0.4],
        filename: 'specification.pdf',
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
      }).save();
    }
  };

  const scrollToHeading = (id, lineIndex) => {
    // Scroll preview container
    const preview = previewRef.current || document.getElementById('preview-pane');
    if (preview) {
      const heading = preview.querySelector(`#${id}`);
      if (heading) {
        const containerTop = preview.getBoundingClientRect().top;
        const headingTop = heading.getBoundingClientRect().top;
        const offset = headingTop - containerTop + preview.scrollTop - 8;
        preview.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
      }
    }

    // Scroll editor textarea approximately to the line
    if (typeof lineIndex === 'number' && editorRef.current) {
      const editor = editorRef.current;
      const totalLines = Math.max(1, (specification.match(/\n/g)?.length || 0) + 1);
      const ratio = Math.min(1, Math.max(0, lineIndex / (totalLines - 1)));
      const maxScroll = editor.scrollHeight - editor.clientHeight;
      const top = Math.max(0, Math.round(maxScroll * ratio));
      editor.scrollTo({ top, behavior: 'smooth' });
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F7F8FC] text-[#2D2E49] font-sans">
      <style>{`
        .prose h1, .prose h2, .prose h3 { border-bottom: 1px solid #e5e7eb; padding-bottom: .3em; }
        .prose img { border-radius: 0.5rem; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
        .prose a { color: #6D6DAF; }
        .prose code { background-color: #f3f4f6; padding: .2em .4em; border-radius: 3px; }
        .prose pre { background-color: #f3f4f6; padding: 1em; border-radius: 0.5rem; }
        .prose blockquote { border-left-color: #C2C2EA; }
        /* Ensure headings aren't hidden under container padding when scrolled */
        .prose h1, .prose h2, .prose h3, .prose h4, .prose h5, .prose h6 { scroll-margin-top: 12px; }
      `}</style>
      <aside className="w-1/4 max-w-sm p-6 bg-white border-r border-gray-200 flex flex-col">
        <h1 className="text-2xl font-bold text-[#4A4E9D] mb-6">Générateur de Spécifications IA</h1>
        <div className="mb-6 overflow-y-auto flex-grow">
          <h2 className="text-sm font-semibold text-[#5B5D7B] uppercase tracking-wider mb-3">Table des matières</h2>
          <ul className="space-y-1 text-sm">
            {tableOfContents.map((h) => (
              <li key={h.id} style={{ paddingLeft: `${(h.level - 1)}rem` }}>
                <a href={`#${h.id}`} onClick={(e) => { e.preventDefault(); scrollToHeading(h.id, h.line); }} className="block text-[#2D2E49] hover:text-[#4A4E9D] transition-colors truncate">{h.text}</a>
              </li>
            ))}
            {tableOfContents.length === 0 && <li className="text-gray-400 italic">Générez un document pour voir le contenu.</li>}
          </ul>
        </div>
        <div className="flex-shrink-0">
          <h2 className="text-sm font-semibold text-[#5B5D7B] uppercase tracking-wider mb-3">Versions</h2>
          <ul className="space-y-1 text-sm max-h-32 overflow-y-auto">
            {versions.map(v => (
              <li key={v.id}>
                <button onClick={() => handleVersionChange(v.id)} className={`w-full text-left px-3 py-2 rounded ${activeVersion === v.id ? 'bg-[#C2C2EA] text-[#4A4E9D] font-semibold' : 'hover:bg-gray-100'}`}>
                  Version {v.id} - {v.timestamp.toLocaleTimeString()}
                </button>
              </li>
            ))}
            {versions.length === 0 && <li className="text-gray-400 italic">Aucune version.</li>}
          </ul>
        </div>
      </aside>
  <main className="flex-1 p-8 flex flex-col min-h-0">
        <div className="flex-shrink-0">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-3xl font-bold text-[#2D2E49]">Votre Spécification Technique</h2>
            <div className="flex items-center space-x-2">
              <button onClick={() => handleExport('md')} className="px-4 py-2 bg-gray-200 text-[#2D2E49] rounded-md hover:bg-gray-300 transition-colors">Exporter en MD</button>
              <button onClick={() => handleExport('pdf')} className="px-4 py-2 bg-gray-200 text-[#2D2E49] rounded-md hover:bg-gray-300 transition-colors">Exporter en PDF</button>
            </div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-4">
            <label htmlFor="projectDescription" className="block text-sm font-medium text-[#5B5D7B] mb-2">1. Entrez l'exigence de haut niveau</label>
            <textarea id="projectDescription" rows="4" className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#6D6DAF]" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} placeholder="Ex: Construire une app web pour..."></textarea>
            <button onClick={handleGenerateSpec} disabled={isLoading} className="mt-3 w-full px-4 py-2 bg-[#4A4E9D] text-white font-semibold rounded-md hover:bg-[#6D6DAF] disabled:bg-gray-400 transition-colors">
              {isLoading ? 'Génération en cours...' : 'Lancer la Génération'}
            </button>
          </div>
          {/* 2. Prompt de modification IA, placé juste après l'exigence initiale */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-6 sticky top-0 z-10">
            <label htmlFor="aiPrompt" className="block text-sm font-medium text-[#5B5D7B] mb-2">2. Demander une modification à l'IA</label>
            <div className="flex space-x-2">
              <input type="text" id="aiPrompt" className="flex-grow p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#6D6DAF]" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Ex: 'Ajoute une user story pour la réinitialisation du mot de passe'" />
              <button onClick={handleAiEdit} disabled={isLoading || !specification} className="px-6 py-2 bg-[#6D6DAF] text-white font-semibold rounded-md hover:bg-[#4A4E9D] disabled:bg-gray-400">
                {isLoading && aiPrompt ? 'En cours...' : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>
        {/* 3. Résultats: éditeur et aperçu */}
        <div className="flex-grow grid grid-cols-2 gap-6 min-h-0">
          <div>
            <label className="block text-sm font-medium text-[#5B5D7B] mb-2">3. Éditeur Markdown</label>
            <textarea ref={editorRef} className="w-full h-[70vh] p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-[#6D6DAF] font-mono text-sm resize-y" value={specification} onChange={handleSpecChange} placeholder="La spécification générée apparaîtra ici..."></textarea>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#5B5D7B] mb-2">4. Aperçu en direct</label>
            <div ref={previewRef} id="preview-pane" className="prose max-w-none p-4 border border-gray-200 rounded-lg bg-white overflow-auto h-[70vh]" dangerouslySetInnerHTML={{ __html: getHtmlFromMarkdown(specification) }} />
          </div>
        </div>
      </main>
    </div>
  );
}

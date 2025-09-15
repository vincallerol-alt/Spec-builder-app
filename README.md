# Spec Builder App (React + Vite)

This project wraps your existing JSX into a runnable React 18 + Vite app with Tailwind CSS, Showdown (Markdown to HTML) and html2pdf.js for export. It also includes a local AI server that can generate a full specification from a high-level requirement and perform RAG-backed edits using Google Gemini 2.5 Flash.

## Requirements
- Node.js 18 or newer
- Windows PowerShell (commands below assume PowerShell)

## Install
```powershell
# From the project folder
npm install
```

## Configure AI (Gemini)
Copy `.env.example` to `.env` and set your key(s):
```powershell
Copy-Item .env.example .env
# Edit .env and set GOOGLE_API_KEY (and OPENAI_API_KEY only if you keep OpenAI elsewhere)
```

## Run the dev server
```powershell
# Run client only
npm run dev

# Or run client + AI server together (default AI server port 8787)
npm run dev:all
```
Open the URL shown (typically http://localhost:5173).

The AI server runs on http://localhost:8787 by default. If the port is busy, you can override it with PowerShell:

```powershell
$env:PORT=8788; node server/index.js
```

Endpoints:
- POST `/api/generate-spec` { description, deepResearch?: boolean } → { updated }
- POST `/api/edit-spec` { spec, versions, prompt } → { updated }

Both endpoints use Gemini 2.5 Flash by default and require `GOOGLE_API_KEY`.

## Build for production
```powershell
npm run build
npm run preview
```

## Notes
- The app files live in `src/` (`App.jsx`, `main.jsx`, and `index.css`).
- Tailwind is enabled and the typography plugin is used for better Markdown rendering.
- If your folder is inside OneDrive, long paths or sync locks can sometimes cause issues. If you hit odd errors, try a local folder outside OneDrive.
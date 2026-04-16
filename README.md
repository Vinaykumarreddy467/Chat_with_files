# DocChat AI - Complete Documentation

## Quick Start

### 1. Prerequisites
- Java 17+
- Maven 3.8+
- Node.js 18+
- Ollama installed and running (`ollama serve`)

### 2. Backend Setup
```bash
cd backend
mvn clean package
java -jar target/doc-chat-backend-1.0.0.jar
```
Backend runs on http://localhost:8080

### 3. Frontend Setup
```bash
cd frontend
npm install
ng serve
```
Frontend runs on http://localhost:4200

### 4. Open in Browser
Go to http://localhost:4200

---

## Project Contents

| File | Description |
|------|-------------|
| `backend-explain.md` | Detailed backend architecture & code explanation |
| `frontend-explain.md` | Detailed frontend architecture & code explanation |
| `backend/` | Spring Boot backend source code |
| `frontend/` | Angular frontend source code |

---

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Angular UI    │────▶│  Spring Boot    │────▶│     Ollama      │
│   (Port 4200)   │     │  (Port 8080)    │     │   (Port 11434) │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

---

## Features

- ✅ Upload documents (PDF, DOCX, XLSX, TXT, MD, HTML)
- ✅ Extract text automatically
- ✅ Chat with AI about document
- ✅ Multiple AI models supported
- ✅ Smooth text animation
- ✅ Session-based conversations

---

## Supported Models

| Model | Speed | Quality | RAM Needed |
|-------|-------|---------|------------|
| tinyllama | ⚡⚡⚡ Fast | Basic | ~1GB |
| llama3.2:3b | ⚡ Fast | Good | ~2GB |
| phi3 | ⚡⚡ Medium | Good | ~2.5GB |
| llama3.1:8b | ⚡⚡⚡ Slow | Best | ~5GB |
| qwen2.5-coder | ⚡⚡⚡ Slow | Best (code) | ~5GB |

---

## Read the Full Documentation

- **Backend:** See `backend-explain.md`
- **Frontend:** See `frontend-explain.md`

These files contain:
- Complete code explanations
- Step-by-step workflows
- Architecture diagrams
- API documentation
- Styling guides

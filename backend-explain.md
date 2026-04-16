# Backend Architecture & Workflow Explained

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [Project Structure](#project-structure)
3. [How It Works - Step by Step](#how-it-works---step-by-step)
4. [Code Deep Dive](#code-deep-dive)
5. [API Endpoints Explained](#api-endpoints-explained)
6. [Key Classes & Their Roles](#key-classes--their-roles)
7. [Document Processing Flow](#document-processing-flow)
8. [Chat/AI Integration Flow](#chatai-integration-flow)
9. [Session Management](#session-management)

---

## Architecture Overview

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Angular   │────▶│   Spring    │────▶│   Ollama    │
│   Frontend  │◀────│   Boot API  │◀────│   (LLM)     │
│   Port 4200 │     │   Port 8080 │     │  Port 11434 │
└─────────────┘     └─────────────┘     └─────────────┘
                          │
                          ▼
                    ┌─────────────┐
                    │  Document   │
                    │ Processors  │
                    │ PDFBox/POI  │
                    └─────────────┘
```

---

## Project Structure

```
backend/
├── pom.xml                                    # Maven configuration
└── src/main/
    ├── java/com/docchat/
    │   └── DocChatApplication.java           # Main application (ALL code here)
    └── resources/
        └── application.yml                   # Configuration
```

**Note:** For simplicity, all backend code is in a single file `DocChatApplication.java`. In production, you would split this into multiple files.

---

## How It Works - Step by Step

### Step 1: Application Startup
```java
public static void main(String[] args) {
    // Create upload directory for temporary files
    uploadDir = Paths.get(System.getProperty("java.io.tmpdir"), "doc-chat-uploads");
    uploadDir.toFile().mkdirs();
    
    // Start Spring Boot application
    SpringApplication.run(DocChatApplication.class, args);
}
```
- Creates a temporary folder to store uploaded files
- Starts the Spring Boot web server on port 8080

### Step 2: Document Upload
```
User uploads PDF/DOCX/TXT file
         │
         ▼
Frontend sends POST /api/upload
         │
         ▼
Backend receives multipart file
         │
         ▼
Save to temporary location
         │
         ▼
Extract text based on file type
         │
         ▼
Store in session (memory)
         │
         ▼
Delete temporary file
         │
         ▼
Return session ID to frontend
```

### Step 3: Chat Request
```
User types question
         │
         ▼
Frontend sends POST /api/chat
         │
         ▼
Backend retrieves session
         │
         ▼
Build prompt with document + history
         │
         ▼
Send to Ollama API
         │
         ▼
Ollama processes (30-60 seconds)
         │
         ▼
Return response to frontend
         │
         ▼
Frontend animates text display
```

---

## Code Deep Dive

### 1. Session Management

```java
// Stores all active sessions in memory
private final Map<String, ChatSession> sessions = new ConcurrentHashMap<>();
```

**Why ConcurrentHashMap?**
- Thread-safe for multiple concurrent requests
- Fast key-value lookups

**ChatSession class:**
```java
static class ChatSession {
    public String sessionId;        // Unique identifier
    public String extractedText;    // Document text content
    public String fileName;         // Original filename
    public List<ChatMessage> history; // Chat history
    
    public ChatSession(String sessionId) {
        this.sessionId = sessionId;
        this.history = new ArrayList<>();
    }
}
```

### 2. Document Upload Endpoint

```java
@PostMapping("/api/upload")
public ResponseEntity<?> uploadDocument(@RequestParam("file") MultipartFile file) {
    // 1. Generate unique session ID
    String sessionId = UUID.randomUUID().toString();
    
    // 2. Save uploaded file to temp location
    Path filePath = uploadDir.resolve(sessionId + "_" + file.getOriginalFilename());
    Files.write(filePath, file.getBytes());
    
    // 3. Extract text based on file type
    String extractedText = extractText(filePath.toString(), file.getOriginalFilename());
    
    // 4. Create session and store in memory
    ChatSession session = new ChatSession(sessionId);
    session.extractedText = extractedText;
    session.fileName = file.getOriginalFilename();
    sessions.put(sessionId, session);
    
    // 5. Delete temp file (save disk space)
    Files.deleteIfExists(filePath);
    
    // 6. Return success response
    return ResponseEntity.ok(Map.of(
        "sessionId", sessionId,
        "fileName", file.getOriginalFilename(),
        "wordCount", extractedText.split("\\s+").length,
        "preview", extractedText.substring(0, Math.min(500, extractedText.length()))
    ));
}
```

### 3. Document Text Extraction

The `extractText()` method handles different file formats:

```java
private String extractText(String filePath, String fileName) {
    // Get file extension
    String ext = fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase();
    
    switch (ext) {
        case "txt": case "md": case "html":
            return Files.readString(Path.of(filePath));  // Simple file reading
        
        case "pdf":
            return extractPdf(filePath);  // Uses Apache PDFBox
        
        case "docx":
            return extractDocx(filePath);  // Uses Apache POI
        
        case "xlsx":
            return extractXlsx(filePath);  // Uses Apache POI
        
        default:
            return "[Unsupported format]";
    }
}
```

**PDF Extraction (Apache PDFBox):**
```java
private String extractPdf(String filePath) throws IOException {
    try (PDDocument document = PDDocument.load(new File(filePath))) {
        PDFTextStripper stripper = new PDFTextStripper();
        return stripper.getText(document);  // Extract all text
    }
}
```

**DOCX Extraction (Apache POI):**
```java
private String extractDocx(String filePath) throws IOException {
    StringBuilder text = new StringBuilder();
    try (XWPFDocument document = new XWPFDocument(new FileInputStream(filePath))) {
        for (XWPFParagraph paragraph : document.getParagraphs()) {
            text.append(paragraph.getText()).append("\n");
        }
    }
    return text.toString();
}
```

### 4. Chat/AI Integration

```java
@PostMapping("/api/chat")
public ResponseEntity<?> chat(@RequestBody Map<String, String> request) {
    // 1. Get parameters
    String sessionId = request.get("sessionId");
    String userMessage = request.get("message");
    String model = request.getOrDefault("model", "llama3.2:3b");
    
    // 2. Retrieve session from memory
    ChatSession session = sessions.get(sessionId);
    if (session == null) {
        return ResponseEntity.status(404).body(Map.of("error", "Session not found"));
    }
    
    // 3. Add user message to history
    session.history.add(new ChatMessage("user", userMessage));
    
    // 4. Build prompt with document + conversation
    String prompt = buildPrompt(session.extractedText, session.history);
    
    // 5. Call Ollama API
    Map<String, Object> ollamaRequest = new HashMap<>();
    ollamaRequest.put("model", model);
    ollamaRequest.put("prompt", prompt);
    ollamaRequest.put("stream", false);  // We want full response
    
    HttpHeaders headers = new HttpHeaders();
    headers.setContentType(MediaType.APPLICATION_JSON);
    HttpEntity<Map<String, Object>> entity = new HttpEntity<>(ollamaRequest, headers);
    
    // 6. Send to Ollama and get response
    ResponseEntity<String> response = restTemplate.postForEntity(
        "http://localhost:11434/api/generate", entity, String.class);
    
    // 7. Parse JSON response
    JsonObject json = JsonParser.parseString(response.getBody()).getAsJsonObject();
    String aiResponse = json.get("response").getAsString();
    
    // 8. Save AI response to history
    session.history.add(new ChatMessage("assistant", aiResponse));
    
    // 9. Return response
    return ResponseEntity.ok(Map.of(
        "response", aiResponse,
        "history", session.history
    ));
}
```

### 5. Prompt Building

```java
private String buildPrompt(String context, List<ChatMessage> history) {
    StringBuilder sb = new StringBuilder();
    
    // System instructions
    sb.append("You are a helpful AI assistant answering questions about the provided document.\n");
    sb.append("Read the document carefully and answer questions based on the content.\n");
    sb.append("If something is not mentioned in the document, you can use your general knowledge.\n\n");
    
    // Document content
    sb.append("=== DOCUMENT CONTENT ===\n").append(context).append("\n\n");
    
    // Conversation history
    sb.append("=== CONVERSATION ===\n");
    for (ChatMessage msg : history) {
        sb.append(msg.role.toUpperCase()).append(": ").append(msg.content).append("\n");
    }
    
    sb.append("\nASSISTANT: ");
    return sb.toString();
}
```

**Prompt Structure:**
```
You are a helpful AI assistant...
=== DOCUMENT CONTENT ===
[Extracted text from user's document]
=== CONVERSATION ===
USER: [User's question]
ASSISTANT: [AI generates answer based on document]
```

### 6. REST Template Configuration

```java
public DocChatApplication() {
    this.restTemplate = new RestTemplate();
}
```
- `RestTemplate` is Spring's HTTP client
- Used to make REST calls to Ollama API

---

## API Endpoints Explained

| Endpoint | Method | Purpose | Request | Response |
|----------|--------|---------|---------|----------|
| `/api/models` | GET | List available Ollama models | None | `["llama3.2:3b", "tinyllama", ...]` |
| `/api/upload` | POST | Upload document | Multipart file | Session info |
| `/api/chat` | POST | Send chat message | `{sessionId, message, model}` | AI response |
| `/api/history/{id}` | GET | Get chat history | Path param: sessionId | Chat messages |
| `/api/document/{id}` | GET | Get extracted text | Path param: sessionId | Document content |

---

## Key Classes & Their Roles

### ChatMessage
```java
static class ChatMessage {
    public String role;      // "user" or "assistant"
    public String content;   // The actual message text
}
```

### ChatSession
```java
static class ChatSession {
    String sessionId;           // Unique ID for this conversation
    String extractedText;      // The uploaded document's text
    String fileName;           // Original filename
    List<ChatMessage> history; // All messages in this session
}
```

---

## Document Processing Flow

```
File Upload → Identify Extension → Choose Parser → Extract Text → Store in Session
     │
     ├── .txt/.md/.html  →  Files.readString()
     │
     ├── .pdf            →  PDFBox (PDFTextStripper)
     │
     ├── .docx           →  Apache POI (XWPFDocument)
     │
     ├── .doc            →  Apache POI (HWPFDocument)
     │
     └── .xlsx           →  Apache POI (WorkbookFactory)
```

---

## Chat/AI Integration Flow

```
User Question
     │
     ▼
Add to History (user role)
     │
     ▼
Build Prompt
  - System instructions
  - Document content
  - Conversation history
     │
     ▼
Call Ollama API
  POST http://localhost:11434/api/generate
  {
    "model": "llama3.2:3b",
    "prompt": "...",
    "stream": false
  }
     │
     ▼
Wait for Response (30-60 seconds)
     │
     ▼
Parse JSON Response
  {
    "response": "AI's answer...",
    "done": true
  }
     │
     ▼
Add to History (assistant role)
     │
     ▼
Return to Frontend
```

---

## Session Management

**In-Memory Storage:**
- Sessions stored in `ConcurrentHashMap`
- Key: sessionId (UUID)
- Value: ChatSession object

**Session Data:**
- Document text (extracted)
- File name
- Chat history

**Limitations:**
- Sessions lost on server restart
- Memory grows with sessions
- Not suitable for production (use Redis/database)

**For Production, You Would:**
1. Store sessions in Redis or database
2. Add session expiration
3. Add authentication
4. Add rate limiting

---

## Dependencies (pom.xml)

```xml
<!-- Spring Boot Web -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
</dependency>

<!-- Apache PDFBox - PDF extraction -->
<dependency>
    <groupId>org.apache.pdfbox</groupId>
    <artifactId>pdfbox</artifactId>
    <version>2.0.32</version>
</dependency>

<!-- Apache POI - Office documents -->
<dependency>
    <groupId>org.apache.poi</groupId>
    <artifactId>poi</artifactId>
    <version>5.2.5</version>
</dependency>

<!-- Google Gson - JSON parsing -->
<dependency>
    <groupId>com.google.code.gson</groupId>
    <artifactId>gson</artifactId>
    <version>2.10.1</version>
</dependency>
```

---

## Configuration (application.yml)

```yaml
server:
  port: 8080
```

---

## Error Handling

All endpoints have try-catch blocks:
```java
try {
    // Business logic
} catch (Exception e) {
    e.printStackTrace();
    return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
}
```

---

## CORS Configuration

```java
@CrossOrigin(origins = "*")
```
Allows Angular frontend (port 4200) to call Spring Boot API (port 8080).

---

## Summary

| Component | Technology | Purpose |
|-----------|------------|---------|
| Framework | Spring Boot 3.2 | REST API framework |
| HTTP Client | RestTemplate | Call Ollama API |
| JSON Parsing | Gson | Parse Ollama responses |
| PDF Processing | Apache PDFBox | Extract text from PDFs |
| Office Processing | Apache POI | Extract text from DOCX/XLSX |
| Storage | ConcurrentHashMap | In-memory session storage |

---

## To Build & Run

```bash
# Build
cd backend
mvn clean package

# Run
java -jar target/doc-chat-backend-1.0.0.jar

# API available at http://localhost:8080
```

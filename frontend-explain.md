# Frontend Architecture & Workflow Explained

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [Project Structure](#project-structure)
3. [How It Works - Step by Step](#how-it-works---step-by-step)
4. [Code Deep Dive](#code-deep-dive)
5. [Service Layer Explained](#service-layer-explained)
6. [Component Flow](#component-flow)
7. [UI State Management](#ui-state-management)
8. [Styling Explained](#styling-explained)
9. [Animation System](#animation-system)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                     Angular App                          │
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │              AppComponent                        │    │
│  │                                                  │    │
│  │  [Upload View]  ←→  [Chat View]                 │    │
│  │       │                    │                     │    │
│  │       │                    │                     │    │
│  │       ▼                    ▼                     │    │
│  │  ┌────────────────┐  ┌────────────────┐        │    │
│  │  │ ChatService    │  │ Type Animation │        │    │
│  │  │ (HTTP Calls)   │  │ (Text Reveal)  │        │    │
│  │  └───────┬────────┘  └────────────────┘        │    │
│  │          │                                    │    │
│  └──────────┼────────────────────────────────────┘    │
│             │                                          │
└─────────────┼──────────────────────────────────────────┘
              │ HTTP/REST
              ▼
┌─────────────────────────┐
│   Spring Boot API       │
│   (Port 8080)          │
└─────────────────────────┘
```

---

## Project Structure

```
frontend/
├── package.json              # Dependencies
├── angular.json              # Angular CLI config
├── tsconfig.json            # TypeScript config
└── src/
    └── app/
        ├── app.module.ts    # Main module
        ├── app.component.ts # Main component (ALL UI code)
        └── services/
            └── chat.service.ts  # API service
```

**Note:** For simplicity, all Angular code is in `app.component.ts`. In production, you would split this into multiple components, services, and modules.

---

## How It Works - Step by Step

### Step 1: Application Loads
```
Angular App Starts
        │
        ▼
AppComponent.ngOnInit()
        │
        ▼
ChatService.getModels()
        │
        ▼
HTTP GET /api/models
        │
        ▼
Populate models dropdown
        │
        ▼
Display Upload View
```

### Step 2: User Uploads Document
```
User drags file OR clicks browse
        │
        ▼
onDrop() or onFileSelected()
        │
        ▼
ChatService.uploadDocument(file)
        │
        ▼
HTTP POST /api/upload
  - Multipart form data
        │
        ▼
Backend extracts text
        │
        ▼
Response: { sessionId, fileName, wordCount }
        │
        ▼
Switch to Chat View
        │
        ▼
Show welcome message
```

### Step 3: User Sends Message
```
User types question + clicks Send
        │
        ▼
sendMessage()
        │
        ▼
Add user message to UI
        │
        ▼
Show typing indicator
        │
        ▼
ChatService.chat(sessionId, message, model)
        │
        ▼
HTTP POST /api/chat
        │
        ▼
Backend → Ollama → Response
        │
        ▼
animateText(response)
        │
        ▼
Character-by-character reveal
        │
        ▼
Hide typing indicator
```

---

## Code Deep Dive

### 1. AppComponent (Main Component)

```typescript
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `...`,
  styles: [`...`]
})
export class AppComponent implements OnInit {
  // State variables
  models: string[] = [];              // Available AI models
  selectedModel = 'llama3.2:3b';      // Currently selected model
  
  sessionId: string | null = null;    // Current session ID
  fileName = '';                      // Uploaded file name
  wordCount = 0;                      // Document word count
  
  messages: Message[] = [];           // Chat messages
  
  userInput = '';                     // Current input
  isLoading = false;                  // Upload loading
  isWaiting = false;                  // Chat waiting
  
  constructor(private chatService: ChatService) {}
}
```

### 2. Message Interface

```typescript
interface Message {
  role: 'user' | 'assistant';  // Who sent the message
  content: string;              // The actual text
}
```

**Why this structure?**
- `role` helps style differently (user = right side, assistant = left side)
- `content` is the displayed text

### 3. File Upload Handling

```typescript
// Drag and drop
onDragOver(event: DragEvent) {
  event.preventDefault();  // Allow drop
  this.isDragOver = true;
}

onDrop(event: DragEvent) {
  event.preventDefault();
  this.isDragOver = false;
  
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    this.uploadFile(files[0]);  // Upload first file
  }
}

// Click to browse
onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    this.uploadFile(input.files[0]);
  }
}
```

### 4. Document Upload

```typescript
uploadFile(file: File) {
  this.isLoading = true;
  this.loadingMessage = `Reading ${file.name}...`;

  this.chatService.uploadDocument(file).subscribe({
    next: (result) => {
      // Success - switch to chat view
      this.sessionId = result.sessionId;
      this.fileName = result.fileName;
      this.wordCount = result.wordCount;
      this.isLoading = false;
      
      // Add welcome message
      this.messages.push({
        role: 'assistant',
        content: `I've read "${result.fileName}" (${result.wordCount} words). Ask me anything!`
      });
    },
    error: (err) => {
      // Handle error
      this.isLoading = false;
      alert('Failed to upload: ' + (err.error?.error || err.message));
    }
  });
}
```

### 5. Sending Chat Message

```typescript
sendMessage() {
  // Validation
  if (!this.userInput.trim() || !this.sessionId || this.isWaiting) return;

  const message = this.userInput.trim();
  
  // Add user message to UI immediately
  this.messages.push({ role: 'user', content: message });
  
  // Clear input
  this.userInput = '';
  
  // Show typing indicator
  this.isWaiting = true;

  // Call API
  this.chatService.chat(this.sessionId, message, this.selectedModel).subscribe({
    next: (result) => {
      // Animate the response
      this.animateText(result.response);
    },
    error: (err) => {
      this.messages.push({
        role: 'assistant',
        content: 'Error: ' + (err.error?.error || 'Something went wrong')
      });
      this.isWaiting = false;
    }
  });
}
```

### 6. Text Animation System

```typescript
private animateText(fullText: string) {
  // Create new message
  const aiMsg: Message = { role: 'assistant', content: '' };
  this.messages.push(aiMsg);
  
  let index = 0;
  
  // Speed: faster for long text, slower for short
  const speed = fullText.length > 300 ? 3 : 8;
  
  const type = () => {
    if (index < fullText.length) {
      // Add one character at a time
      aiMsg.content += fullText[index];
      index++;
      
      // Scroll to bottom
      this.scrollToBottom();
      
      // Schedule next character
      setTimeout(type, speed);
    } else {
      // Done - hide typing indicator
      this.isWaiting = false;
    }
  };
  
  // Start typing
  type();
}
```

**Why character-by-character?**
- Creates anticipation
- Feels more interactive
- Matches user expectation of "thinking"

---

## Service Layer Explained

### ChatService

```typescript
@Injectable({
  providedIn: 'root'
})
export class ChatService {
  readonly baseUrl = 'http://localhost:8080/api';

  constructor(private http: HttpClient) {}

  // Get available AI models
  getModels(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/models`);
  }

  // Upload document
  uploadDocument(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.baseUrl}/upload`, formData);
  }

  // Send chat message
  chat(sessionId: string, message: string, model: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/chat`, {
      sessionId,
      message,
      model
    });
  }

  // Get chat history
  getHistory(sessionId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/history/${sessionId}`);
  }

  // Get extracted text
  getDocument(sessionId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/document/${sessionId}`);
  }
}
```

### Why Use Observable?

```typescript
// Observable = async operation that emits data over time
// Subscribe = start listening for data

this.chatService.chat(...).subscribe({
  next: (data) => { /* handle success */ },
  error: (err) => { /* handle error */ }
});
```

**RxJS Observables:**
- Handle asynchronous HTTP requests
- Support operators (map, filter, retry)
- Can be cancelled
- Part of reactive programming

---

## Component Flow

### Template Structure

```html
<div class="app-container">
  <!-- Header -->
  <header class="header">
    <h1>📄 DocChat AI</h1>
  </header>

  <main class="main-content">
    
    <!-- Upload Section (shown when no session) -->
    <div class="upload-section" *ngIf="!sessionId">
      <!-- Drop zone -->
      <!-- Model selector -->
      <!-- Loading spinner -->
    </div>

    <!-- Chat Section (shown when session exists) -->
    <div class="chat-section" *ngIf="sessionId">
      <!-- Document info bar -->
      <!-- Messages container -->
      <!-- Input area -->
    </div>

  </main>
</div>
```

### View Switching Logic

```typescript
// Show upload if no session
*ngIf="!sessionId"

// Show chat if session exists
*ngIf="sessionId"

// Clear session to go back
clearSession() {
  this.sessionId = null;
  this.messages = [];
  // Shows upload section again
}
```

---

## UI State Management

### State Variables

```typescript
// Upload state
isLoading = false;           // Show spinner during upload
isDragOver = false;           // Highlight drop zone

// Chat state  
isWaiting = false;            // Show typing indicator

// Session data
sessionId: string | null = null;  // Current conversation ID
fileName = '';                     // Uploaded file name
wordCount = 0;                     // Document size

// Messages
messages: Message[] = [];          // All chat messages

// User input
userInput = '';                    // Current typing

// Settings
selectedModel = 'llama3.2:3b';    // AI model choice
models: string[] = [];            // Available models
```

### State Transitions

```
[No Session] ──upload──▶ [Session Active] ──clear──▶ [No Session]
      │                         │
      │                         │
      ▼                         ▼
  [Loading]                [Waiting for AI]
      │                         │
      │                         ▼
      │                    [Typing Animation]
      │                         │
      ◀───────error───────    ◀───────done───────
```

---

## Styling Explained

### CSS Architecture

```typescript
styles: [`
  * { 
    box-sizing: border-box;  /* Include padding in width */
    margin: 0; 
    padding: 0; 
  }
  
  .app-container { ... }     /* Main container */
  .header { ... }             /* Header */
  .upload-section { ... }     /* Upload view */
  .chat-section { ... }      /* Chat view */
  
  /* Components */
  .message { ... }
  .message.user { ... }       /* User messages */
  .message.assistant { ... }  /* AI messages */
  
  /* Animations */
  @keyframes spin { ... }
  @keyframes bounce { ... }
`]
```

### Dark Theme Colors

```typescript
// Background gradient
background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)

// Text colors
color: #eee;                  // Primary text
color: #888;                  // Secondary text
color: #666;                  // Hints

// Accent colors
background: #6366f1;          // Primary buttons (purple)
background: #10b981;          // Success/send (green)

// Borders
border: 1px solid #444;       // Input borders
border: 2px dashed #444;     // Drop zone
```

### Message Styling

```typescript
// All messages
.message {
  display: flex;
  gap: 1rem;
  margin-bottom: 1rem;
}

// User messages - align right
.message.user {
  flex-direction: row-reverse;
}

// Message bubbles
.message-content {
  max-width: 75%;             // Don't stretch full width
  padding: 1rem;
  border-radius: 12px;
  background: rgba(255,255,255,0.1);
}

// User bubble (purple)
.message.user .message-content {
  background: #6366f1;
}

// AI bubble (dark)
.message.assistant .message-content {
  background: rgba(255,255,255,0.1);
}
```

---

## Animation System

### 1. Loading Spinner

```typescript
.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #333;           // Gray track
  border-top-color: #6366f1;        // Purple spinning part
  border-radius: 50%;
  animation: spin 1s linear infinite;  // Continuous rotation
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
```

### 2. Typing Indicator (Bouncing Dots)

```typescript
.typing-indicator {
  display: flex;
  gap: 4px;
}

.typing-indicator span {
  width: 8px;
  height: 8px;
  background: #888;
  border-radius: 50%;
  animation: bounce 1.4s infinite;  // Bounce up and down
}

.typing-indicator span:nth-child(2) { 
  animation-delay: 0.2s;           // Stagger the bounces
}
.typing-indicator span:nth-child(3) { 
  animation-delay: 0.4s;
}

@keyframes bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-4px); }  // Move up
}
```

### 3. Text Typing Effect

```typescript
private animateText(fullText: string) {
  let index = 0;
  
  // Add message to UI
  const aiMsg: Message = { role: 'assistant', content: '' };
  this.messages.push(aiMsg);
  
  // Character by character
  const type = () => {
    if (index < fullText.length) {
      aiMsg.content += fullText[index];  // Append character
      index++;
      this.scrollToBottom();
      setTimeout(type, speed);            // Next character
    } else {
      this.isWaiting = false;            // Done
    }
  };
  
  type();
}
```

### 4. Scroll to Bottom

```typescript
private scrollToBottom() {
  setTimeout(() => {
    const container = document.querySelector('.chat-messages');
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, 10);  // Small delay for DOM update
}
```

---

## Component Lifecycle

```typescript
export class AppComponent implements OnInit {
  
  // 1. Called once after component creation
  ngOnInit() {
    // Load available AI models on startup
    this.loadModels();
  }
  
  // 2. Called when component is destroyed
  ngOnDestroy() {
    // Cleanup subscriptions, timers, etc.
  }
}
```

---

## HTTP Requests Flow

### Upload Document
```
Angular                          Spring Boot
   │                                  │
   │── POST /api/upload ────────────▶│
   │   Content-Type: multipart/form    │
   │   Body: [file binary]           │
   │                                  │
   │◀── 200 OK ──────────────────────│
   │   {sessionId, fileName, ...}    │
   │                                  │
```

### Chat
```
Angular                          Spring Boot                         Ollama
   │                                  │                                  │
   │── POST /api/chat ───────────────▶│                                  │
   │   {sessionId, message, model}   │                                  │
   │                                  │                                  │
   │                                  │── POST /api/generate ───────────▶│
   │                                  │                                  │
   │                                  │◀── streaming response ──────────│
   │                                  │                                  │
   │◀── 200 OK ──────────────────────│                                  │
   │   {response, history}            │                                  │
   │                                  │                                  │
```

---

## Form Handling

### Input Binding
```html
<input [(ngModel)]="userInput" (keyup.enter)="sendMessage()">
```

- `[(ngModel)]` = two-way binding
- `(keyup.enter)` = press Enter to send
- `ngModel` requires `FormsModule` import

### File Selection
```html
<input type="file" #fileInput (change)="onFileSelected($event)">
```

- `#fileInput` = template reference
- `(change)` = fires when file selected
- `accept` attribute filters file types

---

## Angular Concepts Used

| Concept | Usage |
|---------|-------|
| **Component** | AppComponent - all UI logic |
| **Service** | ChatService - HTTP calls |
| **Directives** | *ngIf, *ngFor |
| **Binding** | [(ngModel)], {{ }}, [class] |
| **Events** | (click), (change), (keyup) |
| **Lifecycle** | ngOnInit |
| **RxJS** | Observable, subscribe |

---

## Dependencies (package.json)

```json
{
  "dependencies": {
    "@angular/common": "...",
    "@angular/compiler": "...",
    "@angular/core": "...",
    "@angular/forms": "...",     // For ngModel
    "@angular/platform-browser": "...",
    "rxjs": "...",               // For Observable
    "typescript": "..."
  }
}
```

---

## Build & Run

```bash
# Install dependencies
npm install

# Development server
ng serve
# Opens http://localhost:4200

# Production build
ng build
# Output in dist/
```

---

## Summary

| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Angular 16 | Frontend framework |
| Language | TypeScript | Type-safe JavaScript |
| HTTP | HttpClient | API calls to backend |
| State | Component properties | UI state |
| Styling | Inline CSS | Dark theme UI |
| Animation | CSS + TypeScript | Typing effects |

---

## File Upload → Chat → Response Flow

```
1. User drops file
       ↓
2. HTTP POST /api/upload
       ↓
3. Backend extracts text
       ↓
4. Save session (memory)
       ↓
5. Return sessionId
       ↓
6. Show Chat View
       ↓
7. User types question
       ↓
8. HTTP POST /api/chat
       ↓
9. Backend → Ollama
       ↓
10. Response returns
       ↓
11. Animate text character-by-character
       ↓
12. Ready for next question
```

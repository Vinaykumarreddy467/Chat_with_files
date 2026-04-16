import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatService } from './services/chat.service';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="app-container">
      <header class="header">
        <h1>📄 DocChat AI</h1>
        <p>Upload a document & chat with local AI</p>
      </header>

      <main class="main-content">
        <!-- Upload Section -->
        <div class="upload-section" *ngIf="!sessionId">
          <div class="upload-box" (dragover)="onDragOver($event)" (drop)="onDrop($event)"
               [class.drag-over]="isDragOver" (click)="fileInput.click()">
            <div class="upload-icon">📁</div>
            <h2>Drop document here</h2>
            <p>or click to browse</p>
            <input type="file" #fileInput (change)="onFileSelected($event)"
                   accept=".txt,.pdf,.docx,.xlsx,.md,.html" hidden>
            <button class="btn btn-primary" (click)="$event.stopPropagation(); fileInput.click()">
              Choose File
            </button>
            <p class="supported">PDF, DOCX, XLSX, TXT, MD, HTML</p>
          </div>

          <div class="model-select" *ngIf="models.length > 0">
            <label>Select Model:</label>
            <select [(ngModel)]="selectedModel" class="model-dropdown">
              <option *ngFor="let model of models" [value]="model">{{ model }}</option>
            </select>
            <p class="model-hint">
              <span *ngIf="selectedModel.includes('tinyllama')">⚡ Fastest, less accurate</span>
              <span *ngIf="selectedModel.includes('llama3.2')">⚡ Fast, good accuracy</span>
              <span *ngIf="selectedModel.includes('phi3')">⚡⚡ Balanced</span>
              <span *ngIf="selectedModel.includes('llama3.1') || selectedModel.includes('qwen')">⚡⚡⚡ Slower, most accurate</span>
            </p>
          </div>

          <div *ngIf="isLoading" class="loading">
            <div class="spinner"></div>
            <p>{{ loadingMessage }}</p>
          </div>
        </div>

        <!-- Chat Section -->
        <div class="chat-section" *ngIf="sessionId">
          <div class="doc-info">
            <span class="doc-badge">📄 {{ fileName }}</span>
            <span class="word-count">{{ wordCount }} words</span>
            <span class="model-badge">🤖 {{ selectedModel }}</span>
            <button class="btn btn-small" (click)="clearSession()">New Document</button>
          </div>

          <div class="chat-messages" #chatContainer>
            <div *ngFor="let msg of messages; let i = index"
                 class="message" [class.user]="msg.role === 'user'" [class.assistant]="msg.role === 'assistant'">
              <div class="message-avatar">
                {{ msg.role === 'user' ? '👤' : '🤖' }}
              </div>
              <div class="message-content">
                <div class="message-text">{{ msg.content }}</div>
              </div>
            </div>

            <div *ngIf="isWaiting" class="message assistant">
              <div class="message-avatar">🤖</div>
              <div class="message-content">
                <div class="typing-indicator">
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>
          </div>

          <div class="input-area">
            <input type="text" [(ngModel)]="userInput" (keyup.enter)="sendMessage()"
                   placeholder="Ask about your document..." class="chat-input" [disabled]="isWaiting">
            <button class="btn btn-send" (click)="sendMessage()" [disabled]="!userInput.trim() || isWaiting">
              Send
            </button>
          </div>
        </div>
      </main>
    </div>
  `,
  styles: [`
    * { box-sizing: border-box; margin: 0; padding: 0; }
    
    .app-container {
      min-height: 100vh;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      color: #eee;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    }
    
    .header {
      padding: 1.5rem 2rem;
      text-align: center;
      background: rgba(0,0,0,0.2);
      border-bottom: 1px solid rgba(255,255,255,0.1);
    }
    
    .header h1 { font-size: 1.8rem; margin-bottom: 0.3rem; }
    .header p { color: #888; font-size: 0.9rem; }
    
    .main-content {
      max-width: 900px;
      margin: 0 auto;
      padding: 2rem;
    }
    
    .upload-box {
      border: 2px dashed #444;
      border-radius: 16px;
      padding: 3rem;
      text-align: center;
      background: rgba(255,255,255,0.05);
      transition: all 0.3s;
      cursor: pointer;
    }
    
    .upload-box:hover, .upload-box.drag-over {
      border-color: #6366f1;
      background: rgba(99, 102, 241, 0.1);
    }
    
    .upload-icon { font-size: 3.5rem; margin-bottom: 1rem; }
    .upload-box h2 { margin-bottom: 0.5rem; }
    .upload-box p { color: #888; margin-bottom: 1rem; }
    .supported { font-size: 0.8rem; color: #666 !important; margin-top: 1rem; }
    
    .model-select {
      margin-top: 2rem;
      text-align: center;
    }
    
    .model-select label { display: block; margin-bottom: 0.5rem; color: #888; }
    
    .model-dropdown {
      padding: 0.75rem 1rem;
      border-radius: 8px;
      border: 1px solid #444;
      background: rgba(255,255,255,0.1);
      color: #fff;
      font-size: 1rem;
      min-width: 280px;
    }
    
    .model-hint {
      margin-top: 0.5rem;
      font-size: 0.85rem;
      color: #10b981;
    }
    
    .btn {
      padding: 0.75rem 1.5rem;
      border: none;
      border-radius: 8px;
      cursor: pointer;
      font-size: 1rem;
      transition: all 0.2s;
    }
    
    .btn-primary { background: #6366f1; color: white; }
    .btn-primary:hover { background: #5558e3; }
    .btn-send { background: #10b981; color: white; }
    .btn-send:hover:not(:disabled) { background: #0ea472; }
    .btn-send:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-small { padding: 0.5rem 1rem; font-size: 0.85rem; background: rgba(255,255,255,0.1); color: #fff; }
    
    .loading { text-align: center; padding: 2rem; }
    
    .spinner {
      width: 40px;
      height: 40px;
      border: 3px solid #333;
      border-top-color: #6366f1;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 1rem;
    }
    
    @keyframes spin { to { transform: rotate(360deg); } }
    
    .chat-section { display: flex; flex-direction: column; height: 75vh; }
    
    .doc-info {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 1rem;
      background: rgba(255,255,255,0.05);
      border-radius: 8px;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }
    
    .doc-badge { background: #6366f1; padding: 0.5rem 1rem; border-radius: 20px; font-size: 0.9rem; }
    .model-badge { background: #10b981; padding: 0.3rem 0.8rem; border-radius: 15px; font-size: 0.8rem; }
    .word-count { color: #888; flex: 1; }
    
    .chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 1rem;
      background: rgba(0,0,0,0.2);
      border-radius: 8px;
    }
    
    .message {
      display: flex;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    
    .message.user { flex-direction: row-reverse; }
    
    .message-avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: rgba(255,255,255,0.1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.2rem;
      flex-shrink: 0;
    }
    
    .message.user .message-avatar { background: #6366f1; }
    .message.assistant .message-avatar { background: #10b981; }
    
    .message-content {
      max-width: 75%;
      padding: 1rem;
      border-radius: 12px;
      background: rgba(255,255,255,0.1);
    }
    
    .message.user .message-content { background: #6366f1; }
    
    .message-text {
      white-space: pre-wrap;
      line-height: 1.6;
      word-break: break-word;
    }
    
    .typing-indicator {
      display: flex;
      gap: 4px;
      padding: 0.5rem;
    }
    
    .typing-indicator span {
      width: 8px;
      height: 8px;
      background: #888;
      border-radius: 50%;
      animation: bounce 1.4s infinite;
    }
    
    .typing-indicator span:nth-child(2) { animation-delay: 0.2s; }
    .typing-indicator span:nth-child(3) { animation-delay: 0.4s; }
    
    @keyframes bounce {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-4px); }
    }
    
    .input-area {
      display: flex;
      gap: 1rem;
      margin-top: 1rem;
    }
    
    .chat-input {
      flex: 1;
      padding: 1rem;
      border-radius: 8px;
      border: 1px solid #444;
      background: rgba(255,255,255,0.1);
      color: #fff;
      font-size: 1rem;
    }
    
    .chat-input:focus { outline: none; border-color: #6366f1; }
    .chat-input:disabled { opacity: 0.5; }
  `]
})
export class AppComponent implements OnInit {
  models: string[] = [];
  selectedModel = 'llama3.2:3b';
  
  sessionId: string | null = null;
  fileName = '';
  wordCount = 0;
  messages: Message[] = [];
  
  userInput = '';
  isLoading = false;
  isWaiting = false;
  isDragOver = false;
  loadingMessage = 'Processing...';

  constructor(private chatService: ChatService) {}

  ngOnInit() {
    this.loadModels();
  }

  loadModels() {
    this.chatService.getModels().subscribe({
      next: (models) => {
        this.models = models;
        // Prefer llama3.2:3b for CPU performance
        if (models.includes('llama3.2:3b')) this.selectedModel = 'llama3.2:3b';
        else if (models.includes('tinyllama')) this.selectedModel = 'tinyllama';
        else if (models.length > 0) this.selectedModel = models[0];
      },
      error: (err) => console.error('Failed to load models:', err)
    });
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragOver = false;
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) this.uploadFile(files[0]);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) this.uploadFile(input.files[0]);
  }

  uploadFile(file: File) {
    this.isLoading = true;
    this.loadingMessage = `Reading ${file.name}...`;

    this.chatService.uploadDocument(file).subscribe({
      next: (result) => {
        this.sessionId = result.sessionId;
        this.fileName = result.fileName;
        this.wordCount = result.wordCount;
        this.isLoading = false;
        this.messages.push({
          role: 'assistant',
          content: `I've read "${result.fileName}" (${result.wordCount} words). Ask me anything about it!`
        });
      },
      error: (err) => {
        console.error('Upload failed:', err);
        this.isLoading = false;
        alert('Failed to upload: ' + (err.error?.error || err.message));
      }
    });
  }

  sendMessage() {
    if (!this.userInput.trim() || !this.sessionId || this.isWaiting) return;

    const message = this.userInput.trim();
    this.messages.push({ role: 'user', content: message });
    this.userInput = '';
    this.isWaiting = true;

    this.chatService.chat(this.sessionId, message, this.selectedModel).subscribe({
      next: (result) => {
        this.animateText(result.response);
      },
      error: (err) => {
        console.error('Chat failed:', err);
        this.messages.push({
          role: 'assistant',
          content: 'Error: ' + (err.error?.error || 'Something went wrong')
        });
        this.isWaiting = false;
      }
    });
  }

  private animateText(fullText: string) {
    const aiMsg: Message = { role: 'assistant', content: '' };
    this.messages.push(aiMsg);
    
    let index = 0;
    const speed = fullText.length > 300 ? 3 : 8; // Faster for longer text
    
    const type = () => {
      if (index < fullText.length) {
        aiMsg.content += fullText[index];
        index++;
        this.scrollToBottom();
        setTimeout(type, speed);
      } else {
        this.isWaiting = false;
      }
    };
    
    type();
  }

  clearSession() {
    this.sessionId = null;
    this.fileName = '';
    this.wordCount = 0;
    this.messages = [];
    this.userInput = '';
  }

  private scrollToBottom() {
    setTimeout(() => {
      const container = document.querySelector('.chat-messages');
      if (container) container.scrollTop = container.scrollHeight;
    }, 10);
  }
}

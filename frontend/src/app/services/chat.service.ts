import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  readonly baseUrl = 'http://localhost:8080/api';

  constructor(private http: HttpClient) {}

  getModels(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/models`);
  }

  uploadDocument(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.baseUrl}/upload`, formData);
  }

  chat(sessionId: string, message: string, model: string): Observable<any> {
    return this.http.post(`${this.baseUrl}/chat`, { sessionId, message, model });
  }

  getHistory(sessionId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/history/${sessionId}`);
  }

  getDocument(sessionId: string): Observable<any> {
    return this.http.get(`${this.baseUrl}/document/${sessionId}`);
  }
}

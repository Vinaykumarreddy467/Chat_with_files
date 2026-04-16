package com.docchat;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.*;
import org.springframework.web.client.RestTemplate;

import com.google.gson.*;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;

import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.hwpf.HWPFDocument;
import org.apache.poi.hwpf.extractor.WordExtractor;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

@SpringBootApplication
@RestController
@CrossOrigin(origins = "*")
public class DocChatApplication {

    private final Map<String, ChatSession> sessions = new ConcurrentHashMap<>();
    private static Path uploadDir;
    private final RestTemplate restTemplate;

    public static void main(String[] args) {
        uploadDir = Paths.get(System.getProperty("java.io.tmpdir"), "doc-chat-uploads");
        try {
            uploadDir.toFile().mkdirs();
        } catch (Exception e) {
            System.err.println("Could not create upload dir: " + e.getMessage());
        }
        SpringApplication.run(DocChatApplication.class, args);
    }

    public DocChatApplication() {
        this.restTemplate = new RestTemplate();
    }

    static class ChatMessage {
        public String role;
        public String content;
        public ChatMessage(String role, String content) {
            this.role = role;
            this.content = content;
        }
    }

    static class ChatSession {
        public String sessionId;
        public String extractedText;
        public String fileName;
        public List<ChatMessage> history = new ArrayList<>();
        public ChatSession(String sessionId) {
            this.sessionId = sessionId;
        }
    }

    @GetMapping("/api/models")
    public ResponseEntity<?> getModels() {
        try {
            ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:11434/api/tags", String.class);
            JsonObject json = JsonParser.parseString(response.getBody()).getAsJsonObject();
            JsonArray models = json.getAsJsonArray("models");
            List<String> modelNames = new ArrayList<>();
            for (JsonElement m : models) {
                modelNames.add(m.getAsJsonObject().get("name").getAsString());
            }
            return ResponseEntity.ok(modelNames);
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/api/upload")
    public ResponseEntity<?> uploadDocument(@RequestParam("file") MultipartFile file) {
        String sessionId = UUID.randomUUID().toString();
        try {
            Path filePath = uploadDir.resolve(sessionId + "_" + file.getOriginalFilename());
            Files.write(filePath, file.getBytes());
            String extractedText = extractText(filePath.toString(), file.getOriginalFilename());
            ChatSession session = new ChatSession(sessionId);
            session.extractedText = extractedText;
            session.fileName = file.getOriginalFilename();
            sessions.put(sessionId, session);
            Files.deleteIfExists(filePath);
            return ResponseEntity.ok(Map.of(
                "sessionId", sessionId,
                "fileName", file.getOriginalFilename(),
                "wordCount", extractedText.split("\\s+").length,
                "preview", extractedText.substring(0, Math.min(500, extractedText.length()))
            ));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/api/chat")
    public ResponseEntity<?> chat(@RequestBody Map<String, String> request) {
        String sessionId = request.get("sessionId");
        String userMessage = request.get("message");
        String model = request.getOrDefault("model", "llama3.2:3b");

        ChatSession session = sessions.get(sessionId);
        if (session == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Session not found"));
        }

        try {
            session.history.add(new ChatMessage("user", userMessage));
            String prompt = buildPrompt(session.extractedText, session.history);

            Map<String, Object> ollamaRequest = new HashMap<>();
            ollamaRequest.put("model", model);
            ollamaRequest.put("prompt", prompt);
            ollamaRequest.put("stream", false);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(ollamaRequest, headers);

            ResponseEntity<String> response = restTemplate.postForEntity(
                "http://localhost:11434/api/generate", entity, String.class);

            JsonObject json = JsonParser.parseString(response.getBody()).getAsJsonObject();
            String aiResponse = json.get("response").getAsString();
            session.history.add(new ChatMessage("assistant", aiResponse));

            return ResponseEntity.ok(Map.of(
                "response", aiResponse,
                "history", session.history
            ));
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/api/history/{sessionId}")
    public ResponseEntity<?> getHistory(@PathVariable String sessionId) {
        ChatSession session = sessions.get(sessionId);
        if (session == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Session not found"));
        }
        return ResponseEntity.ok(Map.of("history", session.history, "fileName", session.fileName));
    }

    @GetMapping("/api/document/{sessionId}")
    public ResponseEntity<?> getDocument(@PathVariable String sessionId) {
        ChatSession session = sessions.get(sessionId);
        if (session == null) {
            return ResponseEntity.status(404).body(Map.of("error", "Session not found"));
        }
        return ResponseEntity.ok(Map.of("text", session.extractedText, "fileName", session.fileName));
    }

    private String extractText(String filePath, String fileName) {
        String ext = fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase();
        try {
            switch (ext) {
                case "txt": case "md": case "html": case "htm":
                    return Files.readString(Path.of(filePath));
                case "pdf":
                    return extractPdf(filePath);
                case "docx":
                    return extractDocx(filePath);
                case "doc":
                    return extractDoc(filePath);
                case "xlsx":
                    return extractXlsx(filePath);
                default:
                    try { return Files.readString(Path.of(filePath)); }
                    catch (Exception e) { return "[Binary file - cannot extract text]"; }
            }
        } catch (Exception e) {
            return "[Extraction error: " + e.getMessage() + "]";
        }
    }

    private String extractPdf(String filePath) throws IOException {
        try (PDDocument document = PDDocument.load(new File(filePath))) {
            PDFTextStripper stripper = new PDFTextStripper();
            return stripper.getText(document);
        }
    }

    private String extractDocx(String filePath) throws IOException {
        StringBuilder text = new StringBuilder();
        try (XWPFDocument document = new XWPFDocument(new FileInputStream(filePath))) {
            for (XWPFParagraph paragraph : document.getParagraphs()) {
                text.append(paragraph.getText()).append("\n");
            }
        }
        return text.toString();
    }

    private String extractDoc(String filePath) throws IOException {
        try (HWPFDocument document = new HWPFDocument(new FileInputStream(filePath))) {
            WordExtractor extractor = new WordExtractor(document);
            return extractor.getText();
        }
    }

    private String extractXlsx(String filePath) throws IOException {
        StringBuilder text = new StringBuilder();
        try (Workbook workbook = WorkbookFactory.create(new File(filePath))) {
            for (int i = 0; i < workbook.getNumberOfSheets(); i++) {
                var sheet = workbook.getSheetAt(i);
                text.append("=== Sheet ").append(i + 1).append(" ===\n");
                for (var row : sheet) {
                    for (var cell : row) {
                        text.append(cell.toString()).append(" | ");
                    }
                    text.append("\n");
                }
            }
        }
        return text.toString();
    }

    private String buildPrompt(String context, List<ChatMessage> history) {
        StringBuilder sb = new StringBuilder();
        
        // Use full context for better answers
        sb.append("You are a helpful AI assistant answering questions about the provided document.\n");
        sb.append("Read the document carefully and answer questions based on the content.\n");
        sb.append("If something is not mentioned in the document, you can use your general knowledge to help.\n\n");
        sb.append("=== DOCUMENT CONTENT ===\n").append(context).append("\n\n");
        sb.append("=== CONVERSATION ===\n");
        
        for (ChatMessage msg : history) {
            sb.append(msg.role.toUpperCase()).append(": ").append(msg.content).append("\n");
        }
        sb.append("\nASSISTANT: ");
        return sb.toString();
    }
}

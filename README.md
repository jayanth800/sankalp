# SANKALP — UPSC Civil Services Study & Evaluation App

Sankalp is a comprehensive study planning, practice, and AI evaluation platform tailored for aspirants. It features a Node.js + SQLite backend and a React Native / Expo mobile app.

---

## 📁 Project Structure
- **`backend/`**: Node.js Express server with SQLite database, authentication, adaptive study planner, mock tests, current affairs feeds, and AI proxy.
- **`mobile/`**: React Native / Expo mobile app with custom dark/light themes, study planner, mock tests, syllabus, NCERT books, AI Chatbot, and embedded **Evaluator** web app.

---

## 🚀 Getting Started & Setup

### 1. Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure your `.env` file (ensure `AUTH_SECRET`, `DB_FILE`, and `CHATBOT_URL` are set):
   ```env
   AUTH_SECRET=sankalp_secure_auth_secret_2025
   DB_FILE=sankalp.db
   PORT=4000
   CHATBOT_URL=https://sankalp-ai-jade.vercel.app/api/chat
   ```
4. Run tests or start the server:
   ```bash
   npm test
   npm start
   ```

### 2. Mobile App Setup
1. Navigate to the mobile directory:
   ```bash
   cd mobile
   ```
   *(Note: The project is configured for Expo SDK 58 with React Native 19+).*
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure your local backend IP in `mobile/config.js`:
   ```js
   export default 'http://<YOUR_PC_IP>:4000/api';
   ```
4. Start Expo:
   ```bash
   npx expo start --clear
   ```

---

## 🌟 Key Features & Architecture

### 📊 Progress Logic
* A topic is 0% until studied (completed task, or marked completed in setup).
* Studied = 50%, plus up to 50% from PYQ accuracy (50% credit if no attempts yet).
* Subject = average of its topics; Overall = average of subjects.

### 🧠 Adaptive Plan & Revision
* Missed tasks are marked `"missed"` (history kept) and re-ranked.
* Revision tasks are automatically scheduled for topics with < 60% accuracy or unstudied for 7+ days.

### 💬 AI Chatbot & 🌐 Evaluator Tab
* **AI Chatbot:** Accessible via the floating chat bubble (`💬`) on any screen. Automatically includes personal study context when discussing your plan or weak topics.
* **Evaluator Tab:** Embedded web view in the bottom navigation bar loading your deployed Vercel evaluation platform (`https://sankalp-ai-jade.vercel.app/`).

---

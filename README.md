# SANKALP
Backend (Node + SQLite) in `backend/`, mobile app (Expo / React Native) in `mobile/`.
See the chat instructions for step-by-step setup.

## Progress logic
A topic is 0% until studied (completed task, or marked completed in setup). Studied = 50%, plus up to 50% from PYQ accuracy (50% credit if no attempts yet). Subject = average of its topics; overall = average of subjects. With no activity the app shows "Not enough data yet".
## Weak/strong topics
Need 5+ logged questions on a topic. Weak < 60% accuracy, strong >= 80%.
## Adaptive plan
Each topic is scored by low accuracy, days since last studied, self-marked weak topics and preferred subjects. Missed tasks stay in history (marked "missed") and their topics rank higher next time. Revision tasks are chosen for topics with accuracy < 60% or not studied for 7+ days.
## Chatbot connection
Set CHATBOT_URL in backend/.env to your chatbot's /api/chat endpoint. Replies, sources, retrieval time and conversation id are passed through.
## Not built yet
Notifications, mock-test timer, syllabus/NCERT catalogs, bookmarks, global search. PYQ section links to UPSC's official page; change the link in mobile/App.js to your website.

# MockTalk: An AI-Powered Live Voice Platform for Viva and Interview Practice

**Team Name:** CodeCrafters

**Team Members:**

- MD Ahsan E Elahi — ID: 242-112-001
- Jamir Hossain — ID: 242-112-009
- Shakira Akter - ID: 242-112-017

**Batch:** CSE EVE 35

**Course Name:** WEB + Project

**Instructor Name:** Abu Jafar Md Jakaria

**Submission Date:** November 07, 2026

---

# 1. Overview

Many students struggle with oral examinations (viva voce) and job interviews. Reading notes is not the same as answering questions aloud under time pressure. Practice partners are hard to find, teachers have limited time, and existing AI tools are mostly text-based or ask generic questions that are not connected to the student's own study material.

This project, **MockTalk**, is a web application where a student uploads their study material (lecture notes, slides, a thesis, a CV, or a job description) and then starts a live voice conversation with an AI examiner. The AI asks questions based on the uploaded material, the student answers aloud, and the conversation continues like a phone call for a chosen duration of 5, 10, or 20 minutes. When the call ends, the system saves the full conversation as audio and as a transcript, and produces a report with a score for each question, the points the student missed, and suggestions for improvement. The target users are university students preparing for viva exams and fresh graduates preparing for interviews. The project is relevant because speaking confidently is a skill that only improves with practice, and a low-cost, always-available practice partner can help students who have no other way to rehearse.

**Project objectives**

- Let students practice speaking about their own study material in a realistic, timed, voice-based conversation.
- Give clear, explainable feedback after every session, showing what was covered, what was missed, and how to improve.
- Support both English and Bangla, since many students in our region are more comfortable answering in Bangla.
- Keep the system simple, affordable, and easy to extend, so that new modes or voice providers can be added later.

---

# 2. Project Details

## 2.1 Type of System

MockTalk is a **web-based AI learning platform** with real-time voice interaction. It combines a document-based knowledge system, a live voice conversation service, and a reporting dashboard.

## 2.2 Scope

**Included in scope**

- User registration, login, and a personal dashboard.
- Uploading study material (PDF, DOCX, and pasted text) and extracting its text.
- Two practice modes: **Viva mode** (questions based on study material) and **Interview mode** (questions based on a CV and job description).
- A live, hands-free voice conversation between the student and an AI examiner, limited to 5, 10, or 20 minutes.
- Language selection before the call (English or Bangla).
- Live captions during the call.
- A post-call report with transcript, scores, covered and missed points, and feedback.
- Recording the full conversation audio (when the student agrees) and playing it back from the report.
- Session history and basic progress tracking.
- An admin panel to manage users and monitor usage.

**Not included in scope**

- Video interviews or facial and body-language analysis.
- Panel interviews with multiple AI examiners.
- Native mobile applications (the web app will be mobile-friendly instead).
- Payment processing and billing.
- Official grading or any guarantee of real exam results. Scores are practice feedback only.

## 2.3 Main Modules

| Module                     | Purpose                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| **Authentication**         | Registration, login, session management, and role-based access (student and admin).      |
| **Material Management**    | Upload files, extract text, split it into sections, and store it.                        |
| **Question Planning**      | Generate a plan of topics, questions, and expected key points from the material.         |
| **Live Voice Session**     | Run the real-time voice call, enforce the time limit, and show captions and a countdown. |
| **Evaluation and Reports** | Score the transcript after the call and produce a feedback report.                       |
| **Recording Storage**      | Record the call audio in the browser, store it in private cloud storage, and play it back. |
| **Progress Tracking**      | Store session history and highlight weak topics over time.                               |
| **Admin Dashboard**        | Manage users, view usage statistics, and set usage limits.                               |

## 2.4 Data Model Overview

The database will use a small number of MongoDB collections.

| Collection      | Main fields                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| **users**       | name, email, password hash, role, monthly minute allowance, minutes used, created date                 |
| **materials**   | owner, title, type (notes, CV, job description), extracted text, sections, created date                |
| **sessions**    | owner, materials used, mode, language, duration, status, start time, expiry time, voice provider       |
| **plans**       | session, list of topics, questions, difficulty, and expected key points                                |
| **transcripts** | session, ordered turns (speaker, text, timestamp)                                                      |
| **reports**     | session, overall score, per-question scores, covered points, missed points, feedback, speaking metrics |
| **recordings**  | session, owner, storage key, file type, size, duration, upload status, created date                    |

## 2.5 Key API Routes

| Route                           | Purpose                                                                |
| ------------------------------- | ---------------------------------------------------------------------- |
| `POST /api/materials`           | Upload a file or text, extract content, and store it.                  |
| `POST /api/sessions`            | Create a session, generate the question plan, and issue a voice token. |
| `POST /api/sessions/[id]/end`   | Close the session, save the transcript, and trigger evaluation.        |
| `GET /api/sessions/[id]/report` | Return the report for a finished session.                              |
| `POST /api/sessions/[id]/recording` | Get a secure upload link for the call audio and save its details.  |
| `GET /api/sessions/[id]/recording`  | Get a short-lived link to play the recording.                      |
| `GET /api/sessions`             | List the user's past sessions.                                         |
| `GET /api/admin/usage`          | Return usage statistics for administrators.                            |

---

# 3. Project Features

## 3.1 Target Users

- **Student / Job Seeker:** Uploads material, practices live conversations, and reviews reports.
- **Administrator:** Manages users, monitors usage and system health, and sets minute limits.

## 3.2 Core Features (MVP)

**1. User Registration and Login**
Users create an account with their name, email, and password, and then log in to reach a personal dashboard.

- Passwords are hashed before they are stored, and sessions are protected with secure tokens.
- Each user has a role (student or administrator), and every page and API route checks that role.
- A student can see only their own materials, sessions, and reports.
- Users can log out from any device and can delete their account and stored data.

**2. Study Material Upload**
Students upload the content they want to be examined on. This can be lecture notes, slides, a thesis chapter, a CV, or a job description.

- Supported inputs are PDF files, DOCX files, and pasted plain text.
- The system extracts the text, removes extra formatting, and splits it into sections by heading or length so that long documents stay manageable.
- Students can give each material a title, preview the extracted text, and fix errors before using it.
- A student can keep several materials and combine more than one in a single session.
- Files over a size limit are rejected with a clear message, and unsupported types are blocked.

**3. Mode Selection (Viva and Interview)**
Students pick the type of practice before they start. The mode changes the examiner's questions, tone, and scoring.

- **Viva mode** asks factual and conceptual questions from the study material, followed by "why" and "how" follow-ups to test understanding.
- **Interview mode** asks behavioral, technical, and situational questions based on the student's CV and the target job description.
- The scoring rubric differs by mode. Viva mode rewards accuracy and completeness of key points. Interview mode rewards structure, clarity, and relevance of the answer.

**4. Question Plan Generation**
Before the call starts, the system analyses the uploaded material and prepares a plan for the session.

- The plan lists topics, the questions to ask, their difficulty, and the key points a good answer should contain.
- The number of questions is matched to the chosen duration, for example fewer and deeper questions in a 5-minute session than in a 20-minute session.
- During the call, the plan acts as a guide and not a strict script, so the examiner can skip, repeat, or probe a topic depending on how the student answers.
- The expected key points are saved with the session and are later used to score the answers fairly.

**5. Live Voice Conversation**
This is the core of the system. The student and the AI examiner talk in real time, like a phone call, with no typing and no button holding.

- The student's microphone audio is streamed to a real-time voice AI service, and the AI's spoken reply is played back immediately.
- The system detects when the student has finished speaking, so the AI answers without long pauses.
- If the student starts speaking while the AI is still talking, the AI stops and listens, as a person would.
- The examiner asks one short question at a time, listens to the full answer, and then either probes a missing point or moves to the next question.
- The examiner stays within the uploaded material and says so when a question falls outside it.
- If the connection drops, the student sees a clear message and can reconnect to continue.

**6. Session Duration and Timer**
Students choose a session length of 5, 10, or 20 minutes before starting.

- A countdown timer is visible throughout the call.
- The time limit is enforced on the server by giving the voice connection a short-lived token that expires with the session, so it cannot be bypassed from the browser.
- When about one minute remains, the AI tells the student and brings the conversation to a natural close with a short recap.
- When time ends, the call closes automatically and the system moves on to the evaluation step.
- Used minutes are recorded for every user, which supports usage limits and reporting.

**7. Language Selection**
Students choose the language of the conversation before the call: English or Bangla.

- The choice is passed to the voice service and to the examiner's instructions, so the AI listens and replies in that language.
- Technical terms from the material can be kept in English even in a Bangla conversation, which matches how many students actually speak.
- The language setting is stored with each session so that voice quality can be compared between languages.
- If the voice service handles a language poorly, English mode is available as a fallback.

**8. Live Captions**
The conversation is displayed as text on screen while the call is in progress.

- Both the AI's questions and the student's answers appear as they are spoken.
- Captions let students check whether their speech was heard correctly, which is useful for accents and technical words.
- They also help students who find it easier to follow a question when they can read it.
- The caption text becomes the stored transcript for the session.

**9. Post-Call Report**
When the call ends, the system evaluates the full transcript against the question plan and produces a report.

- The report shows the complete transcript and a score for each question.
- For every question, it lists which key points the student covered and which they missed, so the score is explained and not just a number.
- It includes short written feedback and concrete suggestions, such as topics to revise or ways to structure an answer.
- An overall score and a summary of strengths and weak areas appear at the top.
- The report is clearly labeled as practice feedback and not an official grade.

**10. Session History**
Every completed session is saved so that students can track their preparation.

- A history page lists past sessions with date, mode, language, duration, and overall score.
- Students can open any past session to read the transcript and report again.
- Students can filter or sort sessions, and delete sessions they no longer need.
- The saved history is the basis for progress tracking and weak-topic review.

**11. Conversation Recording and Playback**
The full conversation is saved as audio, so students can listen to how they actually answered.

- Before the call, the student chooses whether to save the recording. Nothing is recorded without this consent, and a recording indicator is shown during the call.
- The browser records both sides of the conversation (the student's microphone and the examiner's voice) into one compressed audio file.
- After the call, the file is uploaded directly to private cloud storage and linked to the session, next to the transcript.
- The report page includes an audio player, so the student can replay the whole conversation or jump to a specific answer.
- Only the owner can play a recording, through a link that expires after a few minutes. Deleting the session or the account deletes the recording too.

## 3.3 Optional and Advanced Features (if time permits)

**1. Weak-Topic Review**
The system remembers which topics a student missed and brings them back in later sessions.

- Each topic keeps a rolling score and a "last practiced" date.
- When a new session is planned, low-scoring or long-unpracticed topics are given priority.
- This turns separate practice sessions into a simple spaced-repetition loop.

**2. Speaking Metrics**
Beyond the content of the answer, the report measures how the student speaks.

- Metrics include speaking pace (words per minute), the number of filler words such as "um" and "like", and the length of long pauses.
- These are calculated from the transcript and timing data, and shown as simple indicators with tips.
- This is especially useful for interview practice, where delivery matters as much as content.

**3. Examiner Personas**
Students choose the style of the examiner to match the situation they are preparing for.

- Examples are a strict professor, a friendly examiner, a technical lead, and an HR interviewer.
- A persona changes the examiner's tone, pace, and how hard it probes weak answers, while the underlying scoring stays consistent.
- This helps students get used to different levels of pressure.

**4. Score Dispute Button**
Because AI scoring can sometimes be wrong, students can challenge a score.

- A student flags a question and adds a short comment.
- The flagged item is stored for review by an administrator, and can later be used to improve the evaluation prompts.
- This builds trust and gives the team a way to measure scoring quality.

**5. Usage Credits**
Because live voice has a real cost per minute, each user gets a limited allowance.

- Administrators set a monthly minute allowance per user or per plan.
- The student sees the remaining minutes before starting a session, and sessions cannot start when the balance is empty.
- The same mechanism allows the platform to be offered later to schools with a fixed quota.

**6. Downloadable Report**
Students can export a finished report as a PDF.

- The PDF contains the summary, scores, covered and missed points, and feedback.
- It can be saved, printed, or shared with a teacher or mentor.

**7. Progress Charts**
A dashboard page shows how the student improves over time.

- Charts display overall score per session, score per topic, and speaking pace trends.
- Students can quickly see which subjects are improving and which still need work.

---

# 4. Functional and Non-Functional Requirements

## 4.1 Functional Requirements

- **FR1:** The system shall allow users to register, log in, and log out securely.
- **FR2:** The system shall allow students to upload PDF or DOCX files, or paste text, and shall extract and store the text.
- **FR3:** The system shall generate a question plan with expected key points from the uploaded material.
- **FR4:** The system shall let students select the mode, language, and duration (5, 10, or 20 minutes) before starting a session.
- **FR5:** The system shall conduct a real-time voice conversation in which the AI asks questions and listens to the student's spoken answers.
- **FR6:** The system shall stop the session automatically when the selected time limit is reached, and shall display the remaining time during the call.
- **FR7:** The system shall store the transcript of each session in the database.
- **FR8:** The system shall generate a report after each session that includes scores, covered points, missed points, and feedback.
- **FR9:** The system shall allow students to view their previous sessions and reports.
- **FR10:** The system shall allow administrators to view and manage users and monitor usage.
- **FR11:** The system shall record the minutes each user spends in sessions and prevent a session from starting when the user's allowance is used up.
- **FR12:** The system shall allow users to delete their materials, sessions, recordings, and account data.
- **FR13:** The system shall, when the student agrees, record the full conversation audio, store it in private cloud storage linked to the session, and allow only that student to play it back.

## 4.2 Non-Functional Requirements

- **Performance:** The AI should begin replying within about 1–2 seconds after the student finishes speaking, so the conversation feels natural. Pages should load within 3 seconds on a typical connection.
- **Security:** Passwords shall be hashed, sessions protected, and API keys kept on the server only. Users can access only their own materials and reports. Time limits shall be enforced on the server, not only in the browser.
- **Privacy:** Conversation audio shall be recorded only when the student agrees before the call. Recordings shall be stored privately, played only by their owner through short-lived links, and deleted together with the session or account.
- **Usability:** The interface shall be simple, mobile-friendly, and usable by students with no technical background. Starting a session should take no more than a few clicks.
- **Scalability:** The system should support many concurrent users without redesign, through stateless server routes and a cloud database.
- **Availability:** The service should handle provider errors gracefully, for example by showing a clear message and allowing the student to retry if the voice connection drops.
- **Maintainability:** The code shall be organized into clear modules, with the voice provider hidden behind one interface, so that a provider can be replaced without rewriting the rest of the application.
- **Accessibility:** Captions, readable fonts, and sufficient color contrast shall be provided so that the app is usable by students with hearing or visual difficulties.

---

# 5. Technology and Tools

| Area                | Technology                                                             |
| ------------------- | ---------------------------------------------------------------------- |
| **Frontend**        | Next.js (React), Tailwind CSS                                          |
| **Backend**         | Next.js API routes and server actions (Node.js)                        |
| **Database**        | MongoDB (Atlas), accessed through Mongoose                             |
| **Authentication**  | NextAuth (Auth.js) or JWT-based authentication                         |
| **Live Voice AI**   | Real-time speech-to-speech: Gemini Live (default) or OpenAI Realtime, chosen in configuration |
| **Text AI**         | Claude (default), OpenAI, Gemini, or OpenRouter for question plans and scoring |
| **File Processing** | `pdf-parse` and `mammoth` for PDF and DOCX text extraction             |
| **File Storage**    | Cloudflare R2 (S3-compatible) for conversation audio recordings        |
| **Version Control** | Git and GitHub                                                         |
| **Deployment**      | Vercel for the web app, MongoDB Atlas for the database                 |
| **Other Tools**     | Postman for API testing, Figma for UI design                           |

**Why this stack is suitable**

- **Next.js** provides the user interface and the backend in one project, which reduces setup time for a two-person team. It also keeps API keys on the server.
- **MongoDB** stores flexible documents such as materials, transcripts, and reports without strict schemas, which fits changing AI output.
- A **real-time speech-to-speech API** provides low-latency voice, turn-taking, and interruption handling without us building a speech pipeline from scratch. The browser connects to the provider with a short-lived token issued by our server.
- The voice layer will sit behind a **provider-neutral interface**, so another provider, or a separate speech-to-text, language-model, and text-to-speech pipeline, can be added in the future without changing the rest of the system.
- **Claude** is used after the call for evaluation, where careful reasoning over the transcript and material matters more than speed.
- **Cloudflare R2** stores audio recordings outside the database. The browser uploads each file directly with a short-lived signed link, so large files do not pass through our server, and playback links expire after a few minutes.

---

# 6. System Architecture

<div style="max-width: 660px; margin: auto;">

```mermaid
flowchart TB
    subgraph BE["Backend: Next.js API and Server"]
        subgraph BEI[" "]
            direction LR
            B1["Authentication"] ~~~ B2["Material processing"] ~~~ B3["Question plan"] ~~~ B4["Session and Others"]
        end
    end
    subgraph FE["Frontend: Next.js (React)"]
        direction TB
        F1["Dashboard"] ~~~ F2["Upload page"] ~~~ F3["Live call UI"] ~~~ F4["Report page"]
    end
    subgraph AIW[" "]
        AI["AI API Claude: scoring and feedback"]
    end
    subgraph DB["Database: MongoDB"]
        direction TB
        D1["users"] ~~~ D2["materials"] ~~~ D3["sessions and plans"] ~~~ D4["transcripts and reports"]
    end
    VOICE["Real-time Voice AI API<br/>speech in, speech out"]
    BE -->|"read and write"| DB
    BE -->|"evaluation request"| AIW
    BE -->|"HTTPS requests"| FE
    DB --> VOICE
    style BEI fill:none,stroke:none
    style AIW fill:none,stroke:none
```

</div>

**Session flow**

1. The student uploads material and selects the mode, language, and duration.
2. The backend extracts the text and generates a question plan.
3. The backend creates a session with an expiry time and issues a short-lived voice token.
4. The browser starts the live call. The AI examiner follows the question plan and adapts to the student's answers.
5. The backend closes the session when time runs out, saves the transcript, and requests an evaluation. The browser uploads the call recording to cloud storage.
6. The student views the report on the dashboard.

---

# 7. Use Case Summary

**Student (Viva practice):** A student uploads chapter notes, selects Viva mode, English or Bangla, and 10 minutes. The AI examiner asks questions one at a time. The student answers aloud. After 10 minutes, the student reads the report and sees which topics were weak.

**Job seeker (Interview practice):** A graduate uploads a CV and a job description, selects Interview mode and 20 minutes. The AI asks behavioral and technical questions linked to the CV. The report highlights unclear answers and suggestions to improve.

**Administrator:** The administrator logs in to the admin dashboard, reviews user accounts and usage minutes, and adjusts usage limits.

**Step-by-step example (Viva practice)**

1. Rahim logs in and uploads his "Database Systems" lecture notes as a PDF.
2. He selects Viva mode, Bangla, and 10 minutes, and presses "Start call".
3. The AI examiner greets him and asks, "What is normalization, and why do we use it?"
4. Rahim answers aloud. The AI notices he forgot to mention redundancy and asks a follow-up about it.
5. After about 10 minutes, the AI thanks him and closes the call.
6. Rahim opens his report and sees a score of 7 out of 10, a list of covered topics, and a note to revise "third normal form". He also replays his recorded answer to hear how he explained it.

---

# 8. Project Timeline

| Phase                               | Duration    | Activities                                                                                                                                             |
| ----------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1. Planning and Design**          | Weeks 1–2   | Finalize requirements, design the database schema, create UI wireframes in Figma, set up the repository, and test voice quality in English and Bangla. |
| **2. Backend Development**          | Weeks 3–6   | Authentication, material upload and text extraction, question plan generation, session and timer logic, and evaluation service.                        |
| **3. Frontend Development**         | Weeks 7–10  | Dashboard, upload page, live call screen with captions and countdown, report page, and session history.                                                |
| **4. Integration and Testing**      | Weeks 11–12 | Connect the live voice service, test on different devices and networks, fix bugs, and gather feedback from classmates.                                 |
| **5. Deployment and Documentation** | Weeks 13–14 | Deploy to Vercel, finalize documentation, prepare the demo, and add optional features if time permits.                                                 |

## 8.1 Testing Plan

- **Unit and API tests:** Check authentication, file extraction, session creation, and timer logic.
- **Voice quality tests:** Record sample answers in English and Bangla and review how well they are understood.
- **Usability tests:** Ask at least five classmates to run a full session and report problems.
- **Device and network tests:** Try the live call on a laptop and a phone, on both fast and slow connections.

## 8.2 Success Criteria

- A student can upload material, start a live session, and receive a report without help.
- Time limits are enforced correctly in every test.
- The AI's first reply arrives within about 1–2 seconds in most turns.
- At least 80% of test users say the questions were relevant to their material.

---

# 9. Risks and Challenges

| Risk                                                                                                          | Impact                            | Mitigation                                                                                                 |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Bangla speech quality** – The voice AI may mishear Bangla, technical terms, or mixed Bangla-English speech. | Poor conversation quality         | Test early with real recordings; allow the English mode as a fallback; keep the voice layer replaceable.   |
| **Voice latency and unstable internet**                                                                       | Unnatural pauses or dropped calls | Use a streaming voice API, show connection status, and allow reconnecting.                                 |
| **Cost of voice AI** – Live voice usage is more expensive than text.                                          | Budget overrun                    | Enforce time limits, add per-user minute caps, and monitor usage from the start.                           |
| **Inaccurate evaluation** – The AI may score a correct answer wrongly.                                        | Loss of user trust                | Show matched and missed points, label scores as practice feedback, and add a dispute option.               |
| **Recording storage and privacy** – Audio files take space and contain students' voices. | Storage cost and privacy concerns | Record only with consent, compress the audio, keep files private with short-lived links, and delete them with the session or account. |
| **Authentication and security**                                                                               | Data exposure                     | Use a proven authentication library, hash passwords, and keep API keys on the server.                      |
| **Database design complexity**                                                                                | Rework later                      | Design the schema early and keep collections simple (users, materials, sessions, reports).                 |
| **Deployment issues** – Serverless hosting does not suit long-lived connections.                              | Broken live calls                 | Connect the browser directly to the voice provider and use the server only for tokens and session control. |
| **Team coordination**                                                                                         | Delays                            | Divide modules clearly, use GitHub branches and pull requests, and hold weekly check-ins.                  |

---

# 10. Conclusion

MockTalk addresses a real problem: students lack a convenient way to practice speaking about their own study material under realistic conditions. By combining document upload, a live voice conversation, and structured feedback in one web platform, the project offers practical value to students preparing for viva exams and interviews. By the end of the semester, the team expects to deliver a working web application with authentication, material upload, a timed live voice session, and a post-call report with transcript and audio playback, deployed online. The team aims to gain hands-on experience in full-stack development with Next.js and MongoDB, real-time web audio, integrating AI services, database design, and working together on a shared codebase.

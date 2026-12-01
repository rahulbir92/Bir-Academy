# Bir Academy – Online MCQ Examination Portal

A simple, beginner-friendly, secure, and reusable online MCQ examination portal built for **Bir Academy for Competitive Examination**.

---

## 🌟 Table of Contents
1. [Project Overview](#-project-overview)
2. [Technology Stack](#-technology-stack)
3. [File Structure](#-file-structure)
4. [Instant Local Testing (Demo Mode)](#-instant-local-testing-demo-mode)
5. [Student Account Management System](#-student-account-management-system)
6. [Google Sheets & Apps Script Setup Guide](#-google-sheets--apps-script-setup-guide)
7. [Database Structure (4 Google Sheets)](#-database-structure-4-google-sheets)
8. [Question & Student Import Guidelines (Excel & CSV)](#-question--student-import-guidelines-excel--csv)
9. [Teacher Administration Workflow](#-teacher-administration-workflow)
10. [Student Portal & Examination Workflow](#-student-portal--examination-workflow)
11. [Student Result Checking Workflow](#-student-result-checking-workflow)
12. [Security & Evaluation Integrity](#-security--evaluation-integrity)

---

## 🏛 Project Overview

The **Bir Academy Online MCQ Examination Portal** empowers teachers and administrators to:
- **Manage Student Accounts**: Create individual student credentials (User ID and Password), batch import students from Excel/CSV, toggle account active/blocked status, and export login slips for students.
- **Student Authentication**: Students log in securely with their assigned **User ID** and **Password** to access their personalized dashboard, attempt active exams, and view past results.
- **Create & Manage Exams**: Configure duration, marks per correct answer, negative marking penalty (0, 0.25, 0.33, 0.5, 1.0), and start/end scheduling windows.
- **Upload Questions**: Import multiple-choice questions easily from **Excel (.xlsx)** or **CSV (.csv)** files with real-time validation and preview.
- **One-Question-at-a-Time Interface**: Distraction-free examination view with live countdown timer, interactive question navigation palette, review flags, and automatic submission upon timeout.
- **Server-Side Evaluation**: Correct answers are **never** exposed to student browsers before submission.
- **Controlled Result Publication**: Results remain private until the teacher clicks **Publish Results**. Once published, students can view and print official **Statements of Marks / Scorecards**.

---

## 💻 Technology Stack

- **Frontend**: HTML5, Responsive CSS3, Vanilla JavaScript (ES6+).
- **Backend**: Google Apps Script (`Code.gs`) deployed as a Serverless Web App.
- **Database**: Google Sheets (4 relational sheets: *Examinations*, *Questions*, *Students*, *Student Responses*).
- **File Parsing & Export**: SheetJS (`xlsx.full.min.js` via CDN) for client-side Excel and CSV reading and credential exports.
- **Frameworks**: None. Strictly zero React, Angular, Vue, Node.js, or Django.

---

## 📂 File Structure

```text
exam_portal_1.1/
├── index.html              # Simple Landing Portal (Student & Admin Login, Live Notice Board)
├── teacher.html            # Teacher Dashboard (Exams, Student Accounts, Excel upload, Results)
├── student.html            # Student Portal (Login, Change Password OTP, Dashboard, 1-Q Exam)
├── results.html            # Result Verification & Official Printable Scorecard Portal
├── style.css               # Clean responsive styling (Navy Blue #0f2b5c, Emerald Green #059669)
├── light_exam_bg.jpg       # Bright, high-key study desk background image
├── script.js               # Common API connectors, Mock DB engine, SheetJS parser, exports
├── config.js               # Configuration file (Google Apps Script Web App URL & settings)
├── Code.gs                 # Complete Google Apps Script backend code
├── sample_questions.xlsx   # Pre-formatted Excel question template (10 questions)
├── sample_questions.csv    # Pre-formatted CSV question template (10 questions)
├── sample_students.xlsx    # Pre-formatted Excel student accounts template (8 sample students)
├── sample_students.csv     # Pre-formatted CSV student accounts template (8 sample students)
├── vercel.json             # Vercel deployment configuration
└── README.md               # Complete setup, deployment, and operational guide
```

---

## ⚡ Instant Local Testing (Demo Mode)

The portal contains a built-in **In-Browser Local Database Engine** backed by `localStorage`. You can run and test everything right now:

### Pre-Configured Test Accounts:
- **Teacher Admin Password**: `admin@biracademy`
- **Student 1**: User ID: `STD101` | Password: `bir123` (Rahul Sharma - Batch A)
- **Student 2**: User ID: `STD102` | Password: `bir123` (Priya Patel - Batch A)
- **Student 3**: User ID: `STD103` | Password: `bir123` (Amit Kumar - Batch B)
- **Pre-Loaded Exam**: `EXAM-2026-DEMO` (*Bir Academy Scholarship Entrance Examination*)

### Quick Walkthrough:
1. Open [http://localhost:8080/index.html](http://localhost:8080/index.html).
2. Go to **Teacher Portal** (`teacher.html`), enter `admin@biracademy`, and switch to the **👥 Manage Students** tab to view, create, or import student accounts.
3. Open **Student Portal** (`student.html`), log in with `STD101` / `bir123`.
4. The student dashboard displays available examinations. Click **Start Examination →**, answer the questions one by one, and submit.
5. Return to `teacher.html`, inspect the submission, and click **📢 Publish Results**.
6. Switch back to the student dashboard or open `results.html` to view and print the candidate's scorecard!

---

## 👥 Student Account Management System

Teachers can manage student access from the **👥 Manage Students** tab in `teacher.html`:

1. **Add Individual Student**:
   - Provide **Student Name**, **User ID** (e.g., `STD105`), **Password** (e.g., `bir123`), **Roll Number**, **Class / Batch**, and optional contact info.
2. **Batch Import Students from Excel or CSV**:
   - Click **📥 Import Excel/CSV**, select a file, review the live validation preview, and save.
   - Use [`sample_students.xlsx`](file:///g:/exam_portal_1.1/sample_students.xlsx) or [`sample_students.csv`](file:///g:/exam_portal_1.1/sample_students.csv).
3. **Export Credentials**:
   - Click **📤 Export Logins (.xlsx / .csv)** to generate credential lists with User IDs and passwords for distribution to students.
4. **Account Controls**:
   - Edit student details, reset passwords, or toggle status (`Active` / `Blocked`) at any time.

---

## 🔑 Administrator Password Management

The administrator login password can be changed from two convenient places:
1. **Directly on the Admin Login Screen (`teacher.html`)**:
   - Click **"🔑 Want to change Admin Password? Click here"**.
   - Enter your **Current Admin Password**, **New Password**, and **Confirm New Password**.
   - Click **"Update Password & Log In"** to save the new credentials and log in automatically.
2. **Inside the Teacher Dashboard**:
   - Click the **"🔑 Change Admin Password"** tab in the navigation bar or top header.
   - Verify your current password and submit your new password.
   - Passwords are encrypted with SHA-256 and salted for enterprise security.

---

## 🚀 Google Sheets & Apps Script Setup Guide

Follow these steps to connect the portal to your live Google Sheets database:

### Step 1: Create the Google Spreadsheet
1. Open [Google Sheets](https://sheets.new).
2. Name the spreadsheet: `Bir Academy Examination Database`.

### Step 2: Open Apps Script
1. In the Google Sheets menu, click **Extensions** > **Apps Script**.
2. Replace any default code in `Code.gs` with the code from [`Code.gs`](file:///g:/exam_portal_1.1/Code.gs).
3. Click the **💾 Save** icon.

### Step 3: Initialize Database Sheets
1. In the Apps Script toolbar, select function **`setupDatabase`** and click **Run**.
2. Authorize Google permissions when prompted (*Review permissions* > *Select Account* > *Advanced* > *Go to Bir Academy* > *Allow*).
3. Check your Google Sheet: four formatted sheets are created automatically:
   - **`Examinations`**
   - **`Questions`**
   - **`Students`**
   - **`Student Responses`**

### Step 4: Deploy as a Web App
1. Click **Deploy** (top right) > **New deployment**.
2. Click ⚙️ next to *Select type* and choose **Web app**.
3. Configuration:
   - **Description**: `Bir Academy Exam API v1`
   - **Execute as**: `Me (your Google account)`
   - **Who has access**: **`Anyone`** *(Required so students can log in and submit)*
4. Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

### Step 5: Connect Frontend to Your Web App URL
- Open `teacher.html`, go to **⚙️ Portal Settings**, paste your Web App URL, and click **Save API URL**.
- Alternatively, paste the URL into `GOOGLE_SCRIPT_URL` in [`config.js`](file:///g:/exam_portal_1.1/config.js).

---

## 🌐 Deploying to Vercel (Free 24/7 Cloud Hosting)

You can host this entire web portal on **Vercel** completely free with a custom domain or free `*.vercel.app` URL, global CDN, and automatic HTTPS.

### How it Works:
- **Vercel** hosts your frontend files (`index.html`, `student.html`, `teacher.html`, `results.html`, CSS, JS, images, templates).
- **Google Sheets + Apps Script** serves as your database & backend engine.
- A pre-configured [`vercel.json`](file:///g:/exam_portal_1.1/vercel.json) file is already included for clean URL routing and security headers.

### Deployment Method 1: Via GitHub (Recommended)
1. Initialize git and push this project folder to a new GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Initial Bir Academy Portal"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/bir-academy-portal.git
   git push -u origin main
   ```
2. Log into [Vercel](https://vercel.com).
3. Click **Add New** > **Project** > Import your GitHub repository.
4. Leave the Framework Preset as **Other** (Root directory: `./`).
5. Click **Deploy**.
6. In ~15 seconds, your website will be live at `https://your-project.vercel.app`!

### Deployment Method 2: Via Vercel CLI (Instant from Terminal)
1. Open PowerShell / Terminal in `g:\exam_portal_1.1`.
2. Run:
   ```bash
   npx vercel
   ```
3. Follow the 3 prompts (Log in > Link to project > Deploy).
4. For production deployment:
   ```bash
   npx vercel --prod
   ```

---

## 📊 Database Structure (4 Google Sheets)

### Sheet 1: `Examinations`
| Column | Name | Description |
|---|---|---|
| A | Exam ID | Unique examination identifier (e.g., `EXAM-2026-DEMO`) |
| B | Exam Name | Title of examination |
| C | Subject | Subject or department category |
| D | Duration (Mins) | Total allowed time in minutes |
| E | Total Marks | Calculated total examination marks |
| F | Marks Per Question | Positive marks awarded per correct answer |
| G | Negative Marking | Penalty deducted per incorrect answer (e.g., 0.25) |
| H | Exam Status | `Active` or `Inactive` |
| I | Result Published | `Yes` or `No` |
| J | Show Answer Key | `Yes` or `No` |
| K | Start Time | Optional start window |
| L | End Time | Optional end window |
| M | Created At | Timestamp of creation |

### Sheet 2: `Questions`
| Column | Name | Description |
|---|---|---|
| A | Question ID | Unique question identifier |
| B | Exam ID | Associated Examination ID |
| C | Question | Question statement text |
| D | Option A | Text for Choice A |
| E | Option B | Text for Choice B |
| F | Option C | Text for Choice C |
| G | Option D | Text for Choice D |
| H | Correct Answer | Correct option key (`A`, `B`, `C`, or `D`) |

### Sheet 3: `Students`
| Column | Name | Description |
|---|---|---|
| A | User ID | Unique student login ID (e.g., `STD101`) |
| B | Password | Login password |
| C | Student Name | Full candidate name |
| D | Roll Number | Student roll or registration number |
| E | Class / Batch | Class, batch, or study group |
| F | Email / Phone | Contact information (optional) |
| G | Status | `Active` or `Blocked` |
| H | Created At | Account creation timestamp |

### Sheet 4: `Student Responses`
| Column | Name | Description |
|---|---|---|
| A | Submission ID | Unique reference tracking code (e.g., `BIR-2026-XXXX`) |
| B | Exam ID | Associated Examination ID |
| C | User ID | Student's User ID |
| D | Student Name | Full candidate name |
| E | Roll Number | Candidate roll number |
| F | Institution / Class | Class / Batch |
| G | Submission Date | Date and time of submission |
| H | Student Answers | JSON string of candidate's selected choices |
| I | Correct Answers | Total correct answers |
| J | Incorrect Answers | Total wrong answers |
| K | Unanswered | Total skipped questions |
| L | Marks Obtained | Final calculated score |
| M | Percentage | Percentage score (%) |
| N | Submission Status | `Submitted` or `Evaluated` |

---

## 📂 Question & Student Import Guidelines (Excel & CSV)

### 1. Questions Template Format
| Column 1 | Column 2 | Column 3 | Column 4 | Column 5 | Column 6 |
|---|---|---|---|---|---|
| `Question` | `Option A` | `Option B` | `Option C` | `Option D` | `Correct Answer` |
| What is the capital of India? | Mumbai | New Delhi | Kolkata | Chennai | `B` |

### 2. Student Accounts Template Format
| Column 1 | Column 2 | Column 3 | Column 4 | Column 5 | Column 6 |
|---|---|---|---|---|---|
| `User ID` | `Password` | `Student Name` | `Roll Number` | `Class / Batch` | `Email / Phone` |
| `STD101` | `bir123` | Rahul Sharma | `BIR-2026-01` | Batch A - UPSC | rahul@example.com |

---

## 🔒 Security & Integrity Highlights (Real Exam Production Ready)

The portal has been engineered with enterprise defense-in-depth security principles so that attackers cannot easily trace, tamper, scrape, or compromise the examination data:

1. **Cryptographic Password Hashing (SHA-256 + Salt)**:
   - Student passwords and teacher credentials are never stored in plain text.
   - All passwords are encrypted with SHA-256 using an institutional cryptographic salt (`BirAcademy_Secured_Exam_Salt_2026`).
   - Password comparisons use constant-time verification.

2. **Session Token Guards & Credential Protection**:
   - Zero hardcoded passwords in client-side configuration (`config.js`).
   - Administrative operations (`createExam`, `saveQuestions`, `publishResults`, `createStudent`, `deleteStudent`, etc.) are protected by `guardAdmin()` which checks cryptographically secure session tokens stored in Google Apps Script `CacheService`.
   - Teachers can update the master administrator password securely in **Settings** → **Change Administrator Password**.

3. **Anti-Brute-Force Rate Limiting**:
   - Protects teacher and student login endpoints against dictionary and credential-stuffing attacks.
   - After 5 consecutive failed login attempts, the target IP/user is automatically locked out for 15 minutes.

4. **Active Anti-Cheating & Exam Lockdown Engine**:
   - **Tab-Switch & Focus Loss Tracking**: Continuously monitors `visibilitychange` and `window.blur`. If a student switches tabs, opens another app, or minimizes the window, a violation is recorded.
   - **Fullscreen Enforcement**: Enters full-screen mode upon exam start and flags violations if exited.
   - **Clipboard & Right-Click Disabling**: Blocks Right-Click Context Menu, Copy, Cut, and Paste during the exam.
   - **Developer Shortcut Blocking**: Disables `F12`, `Ctrl+Shift+I`, `Ctrl+Shift+J`, `Ctrl+Shift+C`, `Ctrl+U` (View Source), `Ctrl+S` (Save), and `Ctrl+P` (Print).
   - **Text Selection Lockdown**: Question text and choices have `user-select: none` enabled to prevent copying into external AI or search tools.
   - **3-Violation Lockout Threshold**: If a student accumulates 3 security violations, the examination is automatically terminated and submitted immediately.

5. **Server-Side Evaluation & Zero Client Leakage**:
   - The `getExamForStudent` backend endpoint completely purges the `Correct Answer` column from data sent to the browser.
   - Answers and marks are evaluated exclusively on the server backend inside an atomic `LockService` critical section.
   - Client-side JavaScript cannot manipulate or falsify scores.

6. **Student Data Privacy & Controlled Publication**:
   - Scores and answer keys remain strictly inaccessible until the teacher explicitly triggers **📢 Publish Results**.
   - Student results are only visible to the respective authenticated student or via their private reference code.

7. **XSS & CSV / Formula Injection Prevention**:
   - Backend `sanitizeInput()` filters out `<script>`, `<iframe>`, and JavaScript event attributes.
   - Prevents Spreadsheet Formula Injection (CSV injection) by automatically prefixing dangerous trigger characters (`=`, `+`, `-`, `@`) with a safe apostrophe (`'`).
   - Client-side universal `escapeHtml()` utility sanitizes all dynamically rendered user and question text.

8. **Production Security Headers (Vercel)**:
   - Configured in `vercel.json` with Content Security Policy (CSP), `X-Frame-Options: DENY` (anti-clickjacking), `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` (HSTS), and `Permissions-Policy`.

---

**Bir Academy for Competitive Examination**  
*All rights reserved © 2026.*

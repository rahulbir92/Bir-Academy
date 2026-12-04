/**
 * BIR ACADEMY FOR COMPETITIVE EXAMINATION
 * Common Application JavaScript (script.js)
 * 
 * Provides:
 * - API Client Bridge (Google Apps Script / Local Mock Backend)
 * - Complete Mock Database Engine (Exams, Questions, Students, Responses)
 * - Student Account Management & Authentication
 * - Excel/CSV Question & Student Account Parsers with SheetJS
 * - Sample Templates and Credential Exporters
 * - UI Dialogs, Modals, and Notifications
 */

// ==========================================
// TOAST NOTIFICATIONS & UI HELPERS
// ==========================================

function showToast(message, type = "info", duration = 4000) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  
  let icon = "ℹ️";
  if (type === "success") icon = "✅";
  if (type === "danger") icon = "❌";
  if (type === "warning") icon = "⚠️";
  
  toast.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px;">
      <span>${icon}</span>
      <span>${message}</span>
    </div>
    <button style="background:none; border:none; cursor:pointer; color:#94a3b8; font-size:1.1rem;" onclick="this.parentElement.remove()">×</button>
  `;
  
  container.appendChild(toast);
  setTimeout(() => {
    if (toast.parentElement) toast.remove();
  }, duration);
}

function showModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add("show");
    document.body.style.overflow = "hidden";
  }
}

function hideModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove("show");
    document.body.style.overflow = "";
  }
}

function getUrlParam(param) {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(param);
}

/**
 * Universal HTML Sanitizer to prevent Cross-Site Scripting (XSS)
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Normalizes Free vs Paid category/membership strings uniformly.
 */
function normalizePaidFree(value) {
  return String(value || "").trim().toLowerCase() === "paid" ? "Paid" : "Free";
}

function isSchemaColumnError(err, colName) {
  const msg = String(err && (err.message || err.details || err.hint) || "").toLowerCase();
  return msg.includes(colName.toLowerCase()) && (msg.includes("column") || msg.includes("schema"));
}

/**
 * Computes standard competition rank (1, 1, 3...) and total participants for an exam.
 */
function computeExamRankStats(examSubmissions, targetSubmission) {
  const list = examSubmissions || [];
  const totalParticipants = list.length;
  if (!targetSubmission || totalParticipants === 0) {
    return { rank: null, totalParticipants };
  }
  const targetMarks = Number(targetSubmission.marksObtained ?? targetSubmission.marks_obtained ?? 0);
  const higherCount = list.filter(s => Number(s.marksObtained ?? s.marks_obtained ?? 0) > targetMarks).length;
  return {
    rank: higherCount + 1,
    totalParticipants
  };
}

/**
 * Shared Answer Key payload builder for both SupabaseBackend and MockBackend.
 */
function buildSubmittedAnswerKeyPayload({ exam, questions, submission, rankStats = {} }) {
  const answers = submission.studentAnswers || {};
  const marksPerQ = Number(exam.marksPerQuestion) || 1;
  const negMark = Number(exam.negativeMarking) || 0;
  const totalQ = questions.length;
  const calcMaxMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(exam.totalMarks) || 100);
  const marksObtained = submission.marksObtained ?? 0;
  const percentage = submission.percentage ?? (calcMaxMarks > 0 ? Math.round((marksObtained / calcMaxMarks) * 10000) / 100 : 0);

  const answerKey = questions.map((q, idx) => {
    const rawChoice = answers[q.questionId];
    const studentAnswer = rawChoice && String(rawChoice).trim() !== "" ? String(rawChoice).trim().toUpperCase() : "Not Attempted";
    const correctAnswer = String(q.correctAnswer || "").trim().toUpperCase();
    const isCorrect = studentAnswer !== "Not Attempted" && studentAnswer === correctAnswer;
    const status = studentAnswer === "Not Attempted" ? "Not Attempted" : (isCorrect ? "Correct" : "Incorrect");
    return {
      index: idx + 1,
      questionId: q.questionId,
      question: q.question || "",
      optionA: q.optionA || "",
      optionB: q.optionB || "",
      optionC: q.optionC || "",
      optionD: q.optionD || "",
      studentAnswer,
      correctAnswer,
      isCorrect,
      status
    };
  });

  return {
    success: true,
    submissionId: submission.submissionId,
    examId: exam.examId,
    examName: exam.examName || "Examination",
    subject: exam.subject || "General",
    studentName: submission.studentName || "Candidate",
    userId: submission.userId || "",
    rollNumber: submission.rollNumber || submission.userId || "N/A",
    submissionDate: submission.submissionDate || "",
    marksPerQuestion: marksPerQ,
    negativeMarking: negMark,
    marksObtained,
    totalMarks: calcMaxMarks,
    percentage,
    correctAnswers: submission.correctAnswers ?? 0,
    incorrectAnswers: submission.incorrectAnswers ?? 0,
    unanswered: submission.unanswered ?? 0,
    totalQuestions: totalQ,
    rank: rankStats.rank ?? null,
    totalParticipants: rankStats.totalParticipants ?? null,
    answerKey
  };
}

let supabaseClient = null;
function getSupabase() {
  if (!supabaseClient && typeof supabase !== "undefined" && CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) {
    try {
      supabaseClient = supabase.createClient(CONFIG.SUPABASE_URL.trim(), CONFIG.SUPABASE_ANON_KEY.trim());
    } catch (e) {
      console.error("Failed to initialize Supabase client:", e);
    }
  }
  return supabaseClient;
}

const SupabaseBackend = {
  getClient() {
    const client = getSupabase();
    if (!client) throw new Error("Supabase is not initialized. Please verify SUPABASE_URL and SUPABASE_ANON_KEY in config.js");
    return client;
  },

  async handleRequest(action, params) {
    const client = this.getClient();

    switch (action) {
      case "ping":
        return { success: true, message: "Supabase connection active.", isSupabase: true };

      case "teacherLogin": {
        const adminPwd = localStorage.getItem("bir_mock_admin_pwd") || "admin@biracademy";
        if (params.password === adminPwd) {
          const token = "sp_teacher_" + Date.now();
          sessionStorage.setItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH, token);
          return { success: true, token, adminToken: token, message: "Teacher authentication successful" };
        }
        return { success: false, error: "Invalid administrator password." };
      }

      case "changeAdminPassword": {
        const oldPassword = String(params.oldPassword || "").trim();
        const newPassword = String(params.newPassword || "").trim();
        const currentAdminPwd = localStorage.getItem("bir_mock_admin_pwd") || "admin@biracademy";
        if (oldPassword !== currentAdminPwd) {
          return { success: false, error: "Current administrator password does not match." };
        }
        if (newPassword.length < 6) {
          return { success: false, error: "New password must be at least 6 characters long." };
        }
        localStorage.setItem("bir_mock_admin_pwd", newPassword);
        const token = "sp_teacher_" + Date.now();
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH, token);
        return { success: true, token, adminToken: token, message: "Administrator password updated successfully." };
      }

      case "getExams": {
        const { data: exams, error: exErr } = await client.from("examinations").select("*").order("created_at", { ascending: false });
        if (exErr) throw exErr;

        const { data: questions } = await client.from("questions").select("exam_id");
        const { data: submissions } = await client.from("submissions").select("exam_id");

        const qCounts = {};
        (questions || []).forEach(q => { qCounts[q.exam_id] = (qCounts[q.exam_id] || 0) + 1; });
        const subCounts = {};
        (submissions || []).forEach(s => { subCounts[s.exam_id] = (subCounts[s.exam_id] || 0) + 1; });

        const mapped = (exams || []).map(e => ({
          examId: e.exam_id,
          examName: e.exam_name,
          subject: e.subject || "General",
          duration: Number(e.duration) || 30,
          totalMarks: Number(e.total_marks) || 100,
          marksPerQuestion: Number(e.marks_per_question) || 1,
          negativeMarking: Number(e.negative_marking) || 0,
          accessType: normalizePaidFree(e.access_type || e.accessType),
          status: e.status || "Active",
          resultPublished: !!e.result_published,
          showAnswerKey: typeof e.show_answer_key !== "undefined" ? !!e.show_answer_key : true,
          startTime: e.start_time || "",
          endTime: e.end_time || "",
          createdAt: e.created_at,
          totalQuestions: qCounts[e.exam_id] || 0,
          totalSubmissions: subCounts[e.exam_id] || 0
        }));

        return { success: true, exams: mapped };
      }

      case "createExam": {
        const examId = params.examId || "EXAM-" + Math.random().toString(36).substr(2, 6).toUpperCase();
        const accessType = normalizePaidFree(params.accessType);
        const newRow = {
          exam_id: examId,
          exam_name: params.examName || "Untitled Exam",
          subject: params.subject || "General",
          duration: Number(params.duration) || 30,
          total_marks: Number(params.totalMarks) || 100,
          marks_per_question: Number(params.marksPerQuestion) || 1,
          negative_marking: Number(params.negativeMarking) || 0,
          access_type: accessType,
          status: params.status || "Active",
          result_published: params.resultPublished === true || params.resultPublished === "Yes",
          show_answer_key: params.showAnswerKey === true || params.showAnswerKey === "Yes",
          start_time: params.startTime || "",
          end_time: params.endTime || ""
        };

        const { error } = await client.from("examinations").insert([newRow]);
        if (error) {
          if (isSchemaColumnError(error, "access_type")) {
            if (accessType === "Free") {
              delete newRow.access_type;
              const { error: retryErr } = await client.from("examinations").insert([newRow]);
              if (retryErr) throw retryErr;
              return { success: true, examId, message: "Exam created! (Run SQL ALTER TABLE to enable Paid category column.)" };
            }
            return { success: false, error: "Supabase needs the 'access_type' column on 'examinations'. Please run the SQL update in Supabase SQL Editor first." };
          }
          throw error;
        }
        return { success: true, examId, message: `${accessType} exam created successfully!` };
      }

      case "saveQuestions": {
        const { examId, questions } = params;
        if (!examId || !questions || !questions.length) {
          return { success: false, error: "No questions provided." };
        }

        // Delete previous questions for this exam
        const { error: delErr } = await client.from("questions").delete().eq("exam_id", examId);
        if (delErr) throw delErr;

        const batchTag = Date.now().toString(36).slice(-4);
        const rows = questions.map((q, idx) => ({
          question_id: `${examId}_Q_${idx + 1}_${batchTag}_${Math.random().toString(36).substr(2, 3)}`,
          exam_id: examId,
          question: q.question,
          option_a: q.optionA,
          option_b: q.optionB,
          option_c: q.optionC,
          option_d: q.optionD,
          correct_answer: String(q.correctAnswer).trim().toUpperCase()
        }));

        const { error } = await client.from("questions").insert(rows);
        if (error) throw error;

        // Auto update totalMarks
        const { data: examData } = await client.from("examinations").select("marks_per_question").eq("exam_id", examId).single();
        const marksPerQ = examData ? Number(examData.marks_per_question) || 1 : 1;
        await client.from("examinations").update({ total_marks: rows.length * marksPerQ }).eq("exam_id", examId);

        return { success: true, count: rows.length, message: `Saved ${rows.length} questions successfully!` };
      }

      case "updateExamStatus": {
        const { error } = await client.from("examinations").update({ status: params.status }).eq("exam_id", params.examId);
        if (error) throw error;
        return { success: true, message: `Exam status changed to ${params.status}` };
      }

      case "updateExamAccess": {
        const accessType = normalizePaidFree(params.accessType);
        const { error } = await client.from("examinations").update({ access_type: accessType }).eq("exam_id", params.examId);
        if (error) {
          if (isSchemaColumnError(error, "access_type")) {
            return { success: false, error: "Please add 'access_type' column to 'examinations' in Supabase SQL Editor first." };
          }
          throw error;
        }
        return { success: true, accessType, message: `Exam category updated to ${accessType}!` };
      }

      case "publishResults": {
        const isPub = (params.publish === true || params.publish === "true" || params.publish === "Yes");
        const updates = { result_published: isPub };
        if (typeof params.showAnswerKey !== "undefined") {
          updates.show_answer_key = (params.showAnswerKey === true || params.showAnswerKey === "true" || params.showAnswerKey === "Yes");
        }
        const { error } = await client.from("examinations").update(updates).eq("exam_id", params.examId);
        if (error) throw error;
        return { success: true, published: isPub, message: isPub ? "Results published successfully!" : "Results unpublished (draft mode)." };
      }

      case "deleteExam": {
        await client.from("submissions").delete().eq("exam_id", params.examId);
        await client.from("questions").delete().eq("exam_id", params.examId);
        const { error } = await client.from("examinations").delete().eq("exam_id", params.examId);
        if (error) throw error;
        return { success: true, message: "Exam and associated records deleted." };
      }

      case "getStudents": {
        const { data, error } = await client.from("students").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        const students = (data || []).map(s => ({
          userId: s.user_id,
          password: s.password,
          studentName: s.student_name,
          rollNumber: s.roll_number || s.user_id,
          classBatch: s.class_batch || "General",
          emailPhone: s.email_phone || "",
          membershipType: normalizePaidFree(s.membership_type || s.membershipType),
          status: s.status || "Active",
          createdAt: s.created_at
        }));
        return { success: true, students };
      }

      case "createStudent": {
        const { userId, password, studentName, rollNumber, classBatch, emailPhone, status, membershipType } = params;
        if (!userId || !password || !studentName) {
          return { success: false, error: "User ID, Password, and Student Name are required." };
        }
        const plan = normalizePaidFree(membershipType);
        const row = {
          user_id: userId.trim(),
          password: password.trim(),
          student_name: studentName.trim(),
          roll_number: (rollNumber || userId).trim(),
          class_batch: (classBatch || "General").trim(),
          email_phone: (emailPhone || "").trim(),
          membership_type: plan,
          status: status || "Active"
        };
        const { error } = await client.from("students").insert([row]);
        if (error) {
          if (error.code === "23505") return { success: false, error: `Student with User ID '${userId}' already exists.` };
          if (isSchemaColumnError(error, "membership_type")) {
            if (plan === "Free") {
              delete row.membership_type;
              const { error: retryErr } = await client.from("students").insert([row]);
              if (retryErr) throw retryErr;
              return { success: true, message: `Student '${studentName}' created!` };
            }
            return { success: false, error: "Please add 'membership_type' column to 'students' in Supabase SQL Editor first." };
          }
          throw error;
        }
        return { success: true, message: `Student '${studentName}' (${plan}) created successfully!` };
      }

      case "importStudents": {
        const incoming = params.students || [];
        if (!incoming.length) return { success: false, error: "No students provided for import." };

        const rows = incoming.map(s => ({
          user_id: String(s.userId || "").trim(),
          password: String(s.password || "bir123").trim(),
          student_name: String(s.studentName || "").trim(),
          roll_number: String(s.rollNumber || s.userId || "").trim(),
          class_batch: String(s.classBatch || "General").trim(),
          email_phone: String(s.emailPhone || "").trim(),
          membership_type: normalizePaidFree(s.membershipType),
          status: s.status || "Active"
        })).filter(s => s.user_id && s.student_name);

        const { data, error } = await client.from("students").upsert(rows, { onConflict: "user_id" }).select();
        if (error) {
          if (isSchemaColumnError(error, "membership_type")) {
            const fallbackRows = rows.map(({ membership_type, ...rest }) => rest);
            const { data: fbData, error: fbErr } = await client.from("students").upsert(fallbackRows, { onConflict: "user_id" }).select();
            if (fbErr) throw fbErr;
            return { success: true, imported: (fbData || fallbackRows).length, message: `Imported ${fallbackRows.length} students successfully!` };
          }
          throw error;
        }
        return { success: true, imported: (data || rows).length, message: `Imported ${rows.length} students successfully!` };
      }

      case "updateStudent": {
        const { userId } = params;
        const updates = {};
        if (params.password) updates.password = params.password;
        if (params.studentName) updates.student_name = params.studentName;
        if (params.rollNumber) updates.roll_number = params.rollNumber;
        if (params.classBatch) updates.class_batch = params.classBatch;
        if (params.emailPhone) updates.email_phone = params.emailPhone;
        if (params.status) updates.status = params.status;
        if (typeof params.membershipType !== "undefined") {
          updates.membership_type = normalizePaidFree(params.membershipType);
        }

        const { error } = await client.from("students").update(updates).eq("user_id", userId);
        if (error) {
          if (isSchemaColumnError(error, "membership_type")) {
            return { success: false, error: "Please add 'membership_type' column to 'students' in Supabase SQL Editor first." };
          }
          throw error;
        }
        return { success: true, message: "Student account updated successfully!" };
      }

      case "deleteStudent": {
        const { error } = await client.from("students").delete().eq("user_id", params.userId);
        if (error) throw error;
        return { success: true, message: "Student account deleted." };
      }

      case "registerNewStudentWithEmailOtp":
      case "registerNewStudentWithOtp":
      case "registerOrLoginWithPhone": {
        const email = String(params.email || "").trim().toLowerCase();
        const phone = String(params.phone || "").replace(/[^0-9]/g, "");
        const rawPassword = String(params.password || "").trim();

        if (email && !email.includes("@")) return { success: false, error: "Please enter a valid email address." };
        if (!email && phone.length !== 10) return { success: false, error: "Please provide a valid email or 10-digit mobile number." };
        if (!rawPassword || rawPassword.length < 5) {
          return { success: false, error: "Please choose a password with at least 5 characters." };
        }

        // Search existing student in Supabase
        const { data: allStudents, error: listErr } = await client.from("students").select("*");
        if (listErr) throw listErr;

        let existing = (allStudents || []).find(s => {
          const sContact = String(s.email_phone || s.phone || s.email || "").trim().toLowerCase();
          const sPhone = sContact.replace(/[^0-9]/g, "");
          return (email && sContact.includes(email)) || (phone && (sPhone.includes(phone) || (sPhone.length >= 10 && phone.includes(sPhone.slice(-10)))));
        });

        if (existing) {
          return {
            success: false,
            error: `An account already exists for ${email || phone}! User ID: '${existing.user_id}'. Please log in with your credentials.`
          };
        }

        // New student registration in Supabase
        const newName = (params.studentName || "").trim() || "Student Candidate";
        const newBatch = (params.classBatch || "").trim() || "General Batch";
        const randomId = Math.floor(1000 + Math.random() * 9000).toString();
        const newRoll = (params.rollNumber || "").trim() || ("BIR-" + (phone ? phone.slice(-4) : randomId));
        let newUserId = "STD" + (phone ? phone.slice(-4) : randomId);

        const newRow = {
          user_id: newUserId,
          password: rawPassword,
          student_name: newName,
          roll_number: newRoll,
          class_batch: newBatch,
          email_phone: email || phone,
          membership_type: "Free",
          status: "Active"
        };

        const { error: insErr } = await client.from("students").insert([newRow]);
        if (insErr) {
          if (isSchemaColumnError(insErr, "membership_type")) {
            delete newRow.membership_type;
            const { error: retryErr } = await client.from("students").insert([newRow]);
            if (retryErr) {
              newRow.user_id = "STD-" + Math.random().toString(36).substr(2, 4).toUpperCase();
              await client.from("students").insert([newRow]);
            }
          } else {
            newRow.user_id = "STD-" + Math.random().toString(36).substr(2, 4).toUpperCase();
            await client.from("students").insert([newRow]);
          }
        }

        const safeStudent = {
          userId: newRow.user_id,
          studentName: newRow.student_name,
          rollNumber: newRow.roll_number,
          classBatch: newRow.class_batch,
          emailPhone: email || phone,
          membershipType: "Free",
          status: "Active"
        };

        const token = "email_auth_" + Date.now();
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.STUDENT_AUTH, token);
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.CURRENT_STUDENT, JSON.stringify(safeStudent));

        return { 
          success: true, 
          student: safeStudent, 
          token, 
          message: `Registration successful! Your assigned User ID is ${safeStudent.userId}. You can now log in anytime using this User ID, your email, and your password.` 
        };
      }

      case "studentLogin": {
        const { userId, password } = params;
        if (!userId || !password) return { success: false, error: "Please enter both User ID / Email / Mobile and Password." };

        const { data: allStudents, error } = await client.from("students").select("*");
        if (error) throw error;

        const cleanInput = String(userId).trim().toLowerCase();
        const cleanDigits = cleanInput.replace(/[^0-9]/g, "");

        const data = (allStudents || []).find(s => {
          const sUid = String(s.user_id || "").toLowerCase();
          const sContact = String(s.email_phone || s.phone || s.email || "").toLowerCase();
          const sPhone = sContact.replace(/[^0-9]/g, "");
          return sUid === cleanInput || sContact === cleanInput || sContact.includes(cleanInput) || (cleanDigits.length >= 10 && sPhone.includes(cleanDigits.slice(-10)));
        });

        if (!data) return { success: false, error: `Student account '${userId}' not found. If new candidate, please Register first.` };
        if (data.password !== String(password).trim()) return { success: false, error: "Incorrect password. Please verify your credentials." };
        if (data.status !== "Active") return { success: false, error: "Your student account is deactivated. Please contact your instructor." };

        const safeStudent = {
          userId: data.user_id,
          studentName: data.student_name,
          rollNumber: data.roll_number || data.user_id,
          classBatch: data.class_batch || "General",
          emailPhone: data.email_phone || "",
          membershipType: normalizePaidFree(data.membership_type || data.membershipType),
          status: data.status
        };

        const token = "sp_stu_" + Date.now();
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.STUDENT_AUTH, token);
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.CURRENT_STUDENT, JSON.stringify(safeStudent));

        return { success: true, token, student: safeStudent, message: `Login successful! Welcome, ${safeStudent.studentName}` };
      }

      case "requestPasswordChangeOtp": {
        const { userId, currentPassword } = params;
        const { data } = await client.from("students").select("password").ilike("user_id", userId.trim()).single();
        if (!data || data.password !== currentPassword) {
          return { success: false, error: "Current password does not match." };
        }
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        sessionStorage.setItem("MOCK_OTP_" + userId.toLowerCase(), JSON.stringify({ otp, expiresAt: Date.now() + 600000 }));
        return { success: true, otp, message: "Verification OTP generated." };
      }

      case "verifyOtpAndChangePassword": {
        const { userId, currentPassword, newPassword, otp } = params;
        const stored = sessionStorage.getItem("MOCK_OTP_" + userId.toLowerCase());
        if (!stored) return { success: false, error: "No active OTP request found." };
        const parsed = JSON.parse(stored);
        if (Date.now() > parsed.expiresAt) return { success: false, error: "OTP has expired." };
        if (String(parsed.otp).trim() !== String(otp).trim()) return { success: false, error: "Invalid OTP code." };

        const { error } = await client.from("students").update({ password: String(newPassword).trim() }).ilike("user_id", userId.trim());
        if (error) throw error;
        sessionStorage.removeItem("MOCK_OTP_" + userId.toLowerCase());
        return { success: true, message: "Password updated successfully!" };
      }

      case "getStudentDashboard": {
        const { userId } = params;
        const uid = String(userId || "").trim();
        const { data: allExams } = await client.from("examinations").select("*");
        const { data: questions } = await client.from("questions").select("exam_id");
        const { data: allSubs } = await client.from("submissions").select("*");
        const { data: studentRow } = await client.from("students").select("*").ilike("user_id", uid).maybeSingle();
        const stuRoll = String(studentRow?.roll_number || "").trim();
        const submissions = (allSubs || []).filter(s =>
          (s.user_id && String(s.user_id).trim().toLowerCase() === uid.toLowerCase()) ||
          (s.roll_number && (
            String(s.roll_number).trim().toLowerCase() === uid.toLowerCase() ||
            (stuRoll && String(s.roll_number).trim().toLowerCase() === stuRoll.toLowerCase())
          ))
        );

        const studentMembership = studentRow ? normalizePaidFree(studentRow.membership_type || studentRow.membershipType) : "Free";

        const qCounts = {};
        (questions || []).forEach(q => { qCounts[q.exam_id] = (qCounts[q.exam_id] || 0) + 1; });

        const subsByExam = {};
        (allSubs || []).forEach(s => {
          if (!subsByExam[s.exam_id]) subsByExam[s.exam_id] = [];
          subsByExam[s.exam_id].push(s);
        });

        const activeExams = (allExams || [])
          .filter(e => e.status === "Active")
          .map(e => ({
            examId: e.exam_id,
            examName: e.exam_name,
            subject: e.subject || "General",
            duration: Number(e.duration) || 30,
            totalMarks: Number(e.total_marks) || 100,
            marksPerQuestion: Number(e.marks_per_question) || 1,
            negativeMarking: Number(e.negative_marking) || 0,
            accessType: normalizePaidFree(e.access_type || e.accessType),
            status: e.status,
            resultPublished: !!e.result_published,
            showAnswerKey: typeof e.show_answer_key !== "undefined" ? !!e.show_answer_key : true,
            startTime: e.start_time || "",
            endTime: e.end_time || "",
            totalQuestions: qCounts[e.exam_id] || 0,
            totalParticipants: (subsByExam[e.exam_id] || []).length
          }));

        const mySubmissions = (submissions || []).map(s => {
          const matchedExam = (allExams || []).find(e => e.exam_id === s.exam_id) || {};
          const isPub = !!matchedExam.result_published;
          const totalQ = (s.correct_answers || 0) + (s.incorrect_answers || 0) + (s.unanswered || 0);
          const marksPerQ = Number(matchedExam.marks_per_question) || 1;
          const totalMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(matchedExam.total_marks) || 100);
          const marksObtained = s.marks_obtained !== null && typeof s.marks_obtained !== "undefined" ? Number(s.marks_obtained) : 0;
          const percentage = s.percentage !== null && typeof s.percentage !== "undefined"
            ? Number(s.percentage)
            : (totalMarks > 0 ? Math.round((marksObtained / totalMarks) * 10000) / 100 : 0);
          const { rank, totalParticipants } = computeExamRankStats(subsByExam[s.exam_id] || [], s);
          return {
            submissionId: s.submission_id,
            examId: s.exam_id,
            examName: matchedExam.exam_name || "Examination",
            subject: matchedExam.subject || "General",
            submissionDate: s.submission_date ? new Date(s.submission_date).toLocaleString() : "",
            correctAnswers: s.correct_answers || 0,
            incorrectAnswers: s.incorrect_answers || 0,
            unanswered: s.unanswered || 0,
            totalQuestions: totalQ,
            marksObtained,
            totalMarks,
            percentage,
            rank,
            totalParticipants,
            resultPublished: isPub,
            showAnswerKey: !!matchedExam.show_answer_key
          };
        });

        return { success: true, exams: activeExams, submissions: mySubmissions, membershipType: studentMembership };
      }

      case "getExamForStudent": {
        const { examId, userId } = params;
        const { data: exam, error: exErr } = await client.from("examinations").select("*").eq("exam_id", examId).single();
        if (exErr || !exam) return { success: false, error: "Examination not found." };
        if (exam.status !== "Active") return { success: false, error: "This examination is not active." };

        const accessType = normalizePaidFree(exam.access_type || exam.accessType);
        if (accessType === "Paid") {
          let isPaidStudent = false;
          if (userId) {
            const { data: stu } = await client.from("students").select("*").ilike("user_id", String(userId).trim()).maybeSingle();
            if (stu && normalizePaidFree(stu.membership_type || stu.membershipType) === "Paid") {
              isPaidStudent = true;
            }
          }
          if (!isPaidStudent) {
            return {
              success: false,
              locked: true,
              accessType: "Paid",
              examName: exam.exam_name,
              error: `🔒 '${exam.exam_name}' is a Paid Test available only for Paid students.`
            };
          }
        }

        // Fetch questions WITHOUT correct_answer
        const { data: questions, error: qErr } = await client
          .from("questions")
          .select("question_id, exam_id, question, option_a, option_b, option_c, option_d")
          .eq("exam_id", examId);

        if (qErr || !questions || !questions.length) {
          return { success: false, error: "No questions uploaded for this exam yet." };
        }

        const sanitized = questions.map(q => ({
          questionId: q.question_id,
          question: q.question,
          optionA: q.option_a,
          optionB: q.option_b,
          optionC: q.option_c,
          optionD: q.option_d
        }));

        return {
          success: true,
          exam: {
            examId: exam.exam_id,
            examName: exam.exam_name,
            subject: exam.subject,
            duration: Number(exam.duration) || 30,
            totalMarks: Number(exam.total_marks) || 100,
            marksPerQuestion: Number(exam.marks_per_question) || 1,
            negativeMarking: Number(exam.negative_marking) || 0,
            accessType: accessType,
            startTime: exam.start_time,
            endTime: exam.end_time
          },
          totalQuestions: sanitized.length,
          questions: sanitized
        };
      }

      case "submitExam": {
        const { examId, userId, studentName, rollNumber, institution, answers = {} } = params;
        if (!examId || !studentName) return { success: false, error: "Missing required details." };

        // Duplicate submission check
        if (userId) {
          const { data: dup } = await client.from("submissions").select("submission_id").eq("exam_id", examId).ilike("user_id", userId.trim());
          if (dup && dup.length > 0) {
            return { success: false, error: "You have already submitted this examination! Duplicate attempts are rejected." };
          }
        }

        const { data: exam } = await client.from("examinations").select("*").eq("exam_id", examId).single();
        const { data: questions } = await client.from("questions").select("*").eq("exam_id", examId);

        if (!questions || !questions.length) return { success: false, error: "No questions found for this exam." };

        const marksPerQ = Number(exam?.marks_per_question) || 1;
        const negMark = Number(exam?.negative_marking) || 0;

        let correctCount = 0;
        let incorrectCount = 0;
        let unansweredCount = 0;

        questions.forEach(q => {
          const choice = answers[q.question_id];
          if (!choice || String(choice).trim() === "") {
            unansweredCount++;
          } else if (String(choice).trim().toUpperCase() === String(q.correct_answer).trim().toUpperCase()) {
            correctCount++;
          } else {
            incorrectCount++;
          }
        });

        const rawMarks = (correctCount * marksPerQ) - (incorrectCount * negMark);
        const maxMarks = questions.length * marksPerQ;
        const marksObtained = Math.max(0, Math.round(rawMarks * 100) / 100);
        const percentage = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 10000) / 100 : 0;

        const submissionId = "BIR-" + new Date().getFullYear() + "-" + Math.random().toString(36).substr(2, 6).toUpperCase();
        const submissionDate = new Date().toISOString();

        const { error: insErr } = await client.from("submissions").insert([{
          submission_id: submissionId,
          exam_id: examId,
          user_id: userId || "",
          student_name: studentName,
          roll_number: rollNumber || userId || "",
          institution: institution || "General",
          submission_date: submissionDate,
          student_answers: answers,
          correct_answers: correctCount,
          incorrect_answers: incorrectCount,
          unanswered: unansweredCount,
          marks_obtained: marksObtained,
          percentage: percentage,
          status: "Submitted"
        }]);

        if (insErr) throw insErr;

        const { data: examSubsAfter } = await client.from("submissions").select("submission_id, marks_obtained").eq("exam_id", examId);
        const { rank, totalParticipants } = computeExamRankStats(examSubsAfter || [{ marks_obtained: marksObtained }], { marks_obtained: marksObtained });

        return {
          success: true,
          submissionId,
          studentName,
          examName: exam?.exam_name || "Examination",
          submissionDate: new Date(submissionDate).toLocaleString(),
          correctAnswers: correctCount,
          incorrectAnswers: incorrectCount,
          unanswered: unansweredCount,
          totalQuestions: questions.length,
          marksObtained,
          totalMarks: Math.round(maxMarks * 100) / 100,
          percentage,
          rank,
          totalParticipants,
          resultPublished: !!exam?.result_published,
          message: "Your examination has been submitted successfully."
        };
      }

      case "getExamSubmissions": {
        const { examId } = params;
        const { data, error } = await client.from("submissions").select("*").eq("exam_id", examId).order("submission_date", { ascending: false });
        if (error) throw error;

        const { data: exMeta } = await client.from("examinations").select("total_marks, marks_per_question").eq("exam_id", examId).maybeSingle();
        const marksPerQ = Number(exMeta?.marks_per_question) || 1;

        const submissions = (data || []).map(s => {
          const totalQ = (s.correct_answers || 0) + (s.incorrect_answers || 0) + (s.unanswered || 0);
          const totalMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(exMeta?.total_marks) || 100);
          return {
            submissionId: s.submission_id,
            examId: s.exam_id,
            userId: s.user_id,
            studentName: s.student_name,
            rollNumber: s.roll_number,
            institution: s.institution,
            submissionDate: s.submission_date ? new Date(s.submission_date).toLocaleString() : "",
            studentAnswers: s.student_answers || {},
            correctAnswers: s.correct_answers || 0,
            incorrectAnswers: s.incorrect_answers || 0,
            unanswered: s.unanswered || 0,
            marksObtained: s.marks_obtained || 0,
            totalMarks,
            percentage: s.percentage || 0,
            status: s.status || "Submitted"
          };
        });

        return { success: true, submissions };
      }

      case "checkStudentResult": {
        const { examId, query } = params;
        const { data: exam, error: exErr } = await client.from("examinations").select("*").eq("exam_id", examId).single();
        if (exErr || !exam) return { success: false, error: "Examination not found." };

        if (!exam.result_published) {
          return {
            success: false,
            published: false,
            message: `Results for '${exam.exam_name}' have not been published yet. Please check back later.`
          };
        }

        // Query submission by submission_id, user_id, or roll_number
        const qStr = String(query || "").trim();
        const { data: subs, error: subErr } = await client.from("submissions").select("*").eq("exam_id", examId);
        if (subErr || !subs) return { success: false, error: "No records found." };

        const matched = subs.find(s =>
          s.submission_id?.toLowerCase() === qStr.toLowerCase() ||
          s.user_id?.toLowerCase() === qStr.toLowerCase() ||
          s.roll_number?.toLowerCase() === qStr.toLowerCase()
        );

        if (!matched) return { success: false, error: `No matching submission found for '${qStr}' in this examination.` };

        let questionsDetail = [];
        if (exam.show_answer_key) {
          const { data: questions } = await client.from("questions").select("*").eq("exam_id", examId);
          const studentAnswers = matched.student_answers || {};

          questionsDetail = (questions || []).map(q => {
            const studentChoice = studentAnswers[q.question_id] || "Not Attempted";
            const correctChoice = String(q.correct_answer).trim().toUpperCase();
            return {
              questionId: q.question_id,
              question: q.question,
              optionA: q.option_a,
              optionB: q.option_b,
              optionC: q.option_c,
              optionD: q.option_d,
              studentAnswer: studentChoice,
              correctAnswer: correctChoice,
              isCorrect: studentChoice === correctChoice
            };
          });
        }

          const totalQ = (matched.correct_answers || 0) + (matched.incorrect_answers || 0) + (matched.unanswered || 0);
          const marksPerQ = Number(exam.marks_per_question) || 1;
          const totalMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(exam.total_marks) || 100);
          const { rank, totalParticipants } = computeExamRankStats(subs, matched);
          return {
          success: true,
          published: true,
          submissionId: matched.submission_id,
          examId: matched.exam_id,
          userId: matched.user_id,
          studentName: matched.student_name,
          rollNumber: matched.roll_number,
          institution: matched.institution,
          submissionDate: matched.submission_date ? new Date(matched.submission_date).toLocaleString() : "",
          correctAnswers: matched.correct_answers || 0,
          incorrectAnswers: matched.incorrect_answers || 0,
          unanswered: matched.unanswered || 0,
          totalQuestions: totalQ,
          marksObtained: matched.marks_obtained || 0,
          totalMarks,
          percentage: matched.percentage || 0,
          rank,
          totalParticipants,
          status: matched.status || "Evaluated",
          examName: exam.exam_name,
          subject: exam.subject,
          showAnswerKey: !!exam.show_answer_key,
          questionsDetail
        };
      }

      case "getSubmittedAnswerKey": {
        const { examId, userId, submissionId } = params;
        if (!examId) return { success: false, error: "Examination ID is required." };

        const uid = String(userId || "").trim().toLowerCase();
        const subId = String(submissionId || "").trim().toLowerCase();
        if (!uid && !subId) {
          return { success: false, error: "Student verification required to view answer key." };
        }

        const { data: allSubs, error: subErr } = await client.from("submissions").select("*").eq("exam_id", examId);
        if (subErr) throw subErr;

        let stuRoll = "";
        if (uid) {
          const { data: studentRow } = await client.from("students").select("roll_number").ilike("user_id", uid).maybeSingle();
          stuRoll = String(studentRow?.roll_number || "").trim().toLowerCase();
        }

        const matched = (allSubs || []).find(s =>
          (subId && String(s.submission_id || "").trim().toLowerCase() === subId) ||
          (uid && String(s.user_id || "").trim().toLowerCase() === uid) ||
          (uid && String(s.roll_number || "").trim().toLowerCase() === uid) ||
          (stuRoll && String(s.roll_number || "").trim().toLowerCase() === stuRoll)
        );

        if (!matched) {
          return { success: false, error: "Answer key is only available after you submit this examination." };
        }

        const { data: exam, error: exErr } = await client.from("examinations").select("*").eq("exam_id", examId).single();
        if (exErr || !exam) return { success: false, error: "Examination not found." };

        const { data: questions, error: qErr } = await client.from("questions").select("*").eq("exam_id", examId);
        if (qErr || !questions || !questions.length) {
          return { success: false, error: "No questions found for this examination." };
        }

        return buildSubmittedAnswerKeyPayload({
          exam: {
            examId: exam.exam_id,
            examName: exam.exam_name,
            subject: exam.subject,
            totalMarks: Number(exam.total_marks) || 100,
            marksPerQuestion: Number(exam.marks_per_question) || 1,
            negativeMarking: Number(exam.negative_marking) || 0
          },
          questions: questions.map(q => ({
            questionId: q.question_id,
            question: q.question,
            optionA: q.option_a,
            optionB: q.option_b,
            optionC: q.option_c,
            optionD: q.option_d,
            correctAnswer: q.correct_answer
          })),
          submission: {
            submissionId: matched.submission_id,
            studentName: matched.student_name,
            userId: matched.user_id,
            rollNumber: matched.roll_number,
            submissionDate: matched.submission_date ? new Date(matched.submission_date).toLocaleString() : "",
            studentAnswers: matched.student_answers || {},
            correctAnswers: matched.correct_answers || 0,
            incorrectAnswers: matched.incorrect_answers || 0,
            unanswered: matched.unanswered || 0,
            marksObtained: matched.marks_obtained ?? 0,
            percentage: matched.percentage ?? 0
          },
          rankStats: computeExamRankStats(allSubs, matched)
        });
      }

      default:
        return { success: false, error: "Action not supported in SupabaseBackend: " + action };
    }
  }
};

// ==========================================
// API CLIENT BRIDGE
// ==========================================

async function apiCall(action, params = {}) {
  const payload = { action, ...params };
  
  // Auto-inject session authentication tokens
  if (!payload.adminToken) {
    const adminToken = sessionStorage.getItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH);
    if (adminToken) payload.adminToken = adminToken;
  }
  if (!payload.studentToken) {
    const studentToken = sessionStorage.getItem(CONFIG.STORAGE_KEYS.STUDENT_AUTH);
    if (studentToken) payload.studentToken = studentToken;
  }
  
  // 1. If Supabase is configured, use lightning-fast Supabase Cloud Database (Handles 500+ concurrent students)
  // Note: Email dispatch actions are forwarded to Google Apps Script (if configured) since Supabase client cannot send Gmail directly.
  if (action !== "sendRegistrationEmailOtp" && CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY && typeof supabase !== "undefined") {
    try {
      return await SupabaseBackend.handleRequest(action, payload);
    } catch (err) {
      console.error("Supabase API error:", err);
      showToast("Supabase error: " + err.message, "danger", 4000);
      return { success: false, error: err.message };
    }
  }

  // 2. If Google Script URL is configured, use Google Apps Script
  const scriptUrl = CONFIG.GOOGLE_SCRIPT_URL ? CONFIG.GOOGLE_SCRIPT_URL.trim() : "";
  if (scriptUrl) {
    try {
      const response = await fetch(scriptUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status} ${response.statusText}`);
      }
      
      return await response.json();
    } catch (err) {
      console.warn("Google Apps Script request failed. Using local storage fallback:", err);
      showToast("Live API connection failed: " + err.message + ". Using local storage fallback.", "warning", 4000);
      return MockBackend.handleRequest(action, payload);
    }
  }
  
  // 3. Fallback to Local In-Browser Mock Backend (Demo Mode)
  return MockBackend.handleRequest(action, payload);
}

// ==========================================
// MOCK BACKEND (IN-BROWSER DATABASE ENGINE)
// ==========================================

const MockBackend = {
  getStorage(key, defaultVal = []) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultVal;
    } catch (e) {
      return defaultVal;
    }
  },
  
  setStorage(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  },
  
  initDemoData() {
    // 1. Initialize Exams
    const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
    if (!exams || exams.length === 0) {
      const demoExam = {
        examId: "EXAM-2026-DEMO",
        examName: "Bir Academy Scholarship Entrance Examination",
        subject: "General Studies & Reasoning",
        duration: 20,
        totalMarks: 50,
        marksPerQuestion: 2,
        negativeMarking: 0.5,
        status: "Active",
        resultPublished: false,
        showAnswerKey: true,
        startTime: "",
        endTime: "",
        createdAt: new Date().toISOString(),
        totalQuestions: 5,
        totalSubmissions: 0
      };
      
      const demoQuestions = [
        {
          questionId: "Q_1",
          examId: "EXAM-2026-DEMO",
          question: "Who was the first President of Independent India?",
          optionA: "Dr. B. R. Ambedkar",
          optionB: "Dr. Rajendra Prasad",
          optionC: "Pandit Jawaharlal Nehru",
          optionD: "Sardar Vallabhbhai Patel",
          correctAnswer: "B"
        },
        {
          questionId: "Q_2",
          examId: "EXAM-2026-DEMO",
          question: "What is the primary currency of Japan?",
          optionA: "Yuan",
          optionB: "Won",
          optionC: "Yen",
          optionD: "Ringgit",
          correctAnswer: "C"
        },
        {
          questionId: "Q_3",
          examId: "EXAM-2026-DEMO",
          question: "Which organ in the human body is primarily responsible for filtering blood?",
          optionA: "Heart",
          optionB: "Lungs",
          optionC: "Liver",
          optionD: "Kidneys",
          correctAnswer: "D"
        },
        {
          questionId: "Q_4",
          examId: "EXAM-2026-DEMO",
          question: "If a train travels 120 km in 2 hours, what is its average speed in km/h?",
          optionA: "50 km/h",
          optionB: "60 km/h",
          optionC: "70 km/h",
          optionD: "80 km/h",
          correctAnswer: "B"
        },
        {
          questionId: "Q_5",
          examId: "EXAM-2026-DEMO",
          question: "Which gas is most abundant in the Earth's atmosphere?",
          optionA: "Oxygen",
          optionB: "Carbon Dioxide",
          optionC: "Nitrogen",
          optionD: "Argon",
          correctAnswer: "C"
        }
      ];
      
      this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, [demoExam]);
      this.setStorage(CONFIG.STORAGE_KEYS.QUESTIONS, demoQuestions);
      this.setStorage(CONFIG.STORAGE_KEYS.RESPONSES, []);
    }

    // 2. Initialize Students
    const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
    if (!students || students.length === 0) {
      const demoStudents = [
        {
          userId: "STD101",
          password: "bir123",
          studentName: "Rahul Sharma",
          rollNumber: "BIR-2026-01",
          classBatch: "Batch A - UPSC Foundation",
          emailPhone: "rahul@example.com",
          status: "Active",
          createdAt: new Date().toISOString()
        },
        {
          userId: "STD102",
          password: "bir123",
          studentName: "Priya Patel",
          rollNumber: "BIR-2026-02",
          classBatch: "Batch A - UPSC Foundation",
          emailPhone: "priya@example.com",
          status: "Active",
          createdAt: new Date().toISOString()
        },
        {
          userId: "STD103",
          password: "bir123",
          studentName: "Amit Kumar",
          rollNumber: "BIR-2026-03",
          classBatch: "Batch B - State PSC",
          emailPhone: "amit@example.com",
          status: "Active",
          createdAt: new Date().toISOString()
        }
      ];
      this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, demoStudents);
    }
  },

  _getAdminPassword() {
    return localStorage.getItem("bir_mock_admin_pwd") || "admin@biracademy";
  },
  
  _setAdminPassword(newPwd) {
    localStorage.setItem("bir_mock_admin_pwd", newPwd);
  },

  changeAdminPassword(params) {
    const oldPassword = String(params.oldPassword || "").trim();
    const newPassword = String(params.newPassword || "").trim();
    if (!oldPassword || !newPassword) {
      return { success: false, error: "Current password and new password are both required." };
    }
    if (oldPassword !== this._getAdminPassword()) {
      return { success: false, error: "Current administrator password does not match." };
    }
    if (newPassword.length < 6) {
      return { success: false, error: "New password must be at least 6 characters long." };
    }
    this._setAdminPassword(newPassword);
    const token = "mock_teacher_token_" + Date.now();
    sessionStorage.setItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH, token);
    return { success: true, token, adminToken: token, message: "Administrator password updated successfully." };
  },

  handleRequest(action, params) {
    this.initDemoData();

    // Guard administrative actions in MockBackend
    const adminActions = [
      "createExam", "saveQuestions", "updateExamStatus", "publishResults",
      "deleteExam", "getExamSubmissions", "getStudents", "createStudent",
      "importStudents", "updateStudent", "deleteStudent"
    ];
    if (adminActions.includes(action)) {
      const token = params.adminToken || sessionStorage.getItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH);
      if (!token) {
        return { success: false, error: "Unauthorized Access: Administrator session token required." };
      }
    }
    
    switch (action) {
      case "ping":
        return { success: true, message: "Local Mock Backend active.", isMock: true };
        
      case "teacherLogin":
        if (params.password === this._getAdminPassword()) {
          const token = "mock_teacher_token_" + Date.now();
          sessionStorage.setItem(CONFIG.STORAGE_KEYS.TEACHER_AUTH, token);
          return { success: true, token, adminToken: token, message: "Teacher login successful" };
        } else {
          return { success: false, error: "Invalid administrator credentials. Please check your password." };
        }

      case "changeAdminPassword":
        return this.changeAdminPassword(params);

      // ------------------------------------------
      // STUDENT ACCOUNT MANAGEMENT (TEACHER)
      // ------------------------------------------
      case "getStudents": {
        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS).map(s => ({
          ...s,
          membershipType: normalizePaidFree(s.membershipType)
        }));
        return { success: true, students };
      }

      case "createStudent": {
        const { userId, password, studentName, rollNumber, classBatch, emailPhone, status, membershipType } = params;
        if (!userId || !password || !studentName) {
          return { success: false, error: "User ID, Password, and Student Name are required." };
        }

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        if (students.find(s => s.userId.toLowerCase() === userId.trim().toLowerCase())) {
          return { success: false, error: `A student with User ID '${userId}' already exists.` };
        }

        const plan = normalizePaidFree(membershipType);
        const newStudent = {
          userId: userId.trim(),
          password: password.trim(),
          studentName: studentName.trim(),
          rollNumber: (rollNumber || userId).trim(),
          classBatch: (classBatch || "General").trim(),
          emailPhone: (emailPhone || "").trim(),
          membershipType: plan,
          status: status || "Active",
          createdAt: new Date().toISOString()
        };

        students.unshift(newStudent);
        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);
        return { success: true, userId: newStudent.userId, message: `Student '${studentName}' (${plan}) created successfully!` };
      }

      case "importStudents": {
        const { students: incoming } = params;
        if (!incoming || !incoming.length) return { success: false, error: "No students provided for import." };

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const existingMap = new Set(students.map(s => s.userId.toLowerCase()));
        let imported = 0;
        let skipped = 0;

        incoming.forEach(s => {
          const uId = String(s.userId || "").trim();
          const sName = String(s.studentName || "").trim();
          if (!uId || !sName || existingMap.has(uId.toLowerCase())) {
            skipped++;
            return;
          }

          existingMap.add(uId.toLowerCase());
          students.push({
            userId: uId,
            password: String(s.password || "bir123").trim(),
            studentName: sName,
            rollNumber: String(s.rollNumber || uId).trim(),
            classBatch: String(s.classBatch || "General").trim(),
            emailPhone: String(s.emailPhone || "").trim(),
            membershipType: normalizePaidFree(s.membershipType),
            status: s.status || "Active",
            createdAt: new Date().toISOString()
          });
          imported++;
        });

        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);
        return { success: true, imported, skipped, message: `Imported ${imported} students successfully (${skipped} skipped).` };
      }

      case "updateStudent": {
        const { userId } = params;
        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const target = students.find(s => s.userId.toLowerCase() === String(userId).trim().toLowerCase());
        if (!target) return { success: false, error: "Student not found." };

        if (params.password) target.password = params.password;
        if (params.studentName) target.studentName = params.studentName;
        if (params.rollNumber) target.rollNumber = params.rollNumber;
        if (params.classBatch) target.classBatch = params.classBatch;
        if (params.emailPhone) target.emailPhone = params.emailPhone;
        if (params.status) target.status = params.status;
        if (typeof params.membershipType !== "undefined") {
          target.membershipType = normalizePaidFree(params.membershipType);
        }

        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);
        return { success: true, message: "Student account updated successfully!" };
      }

      case "deleteStudent": {
        const { userId } = params;
        let students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        students = students.filter(s => s.userId.toLowerCase() !== String(userId).trim().toLowerCase());
        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);
        return { success: true, message: "Student account deleted." };
      }

      // ------------------------------------------
      // STUDENT AUTHENTICATION & PORTAL
      // ------------------------------------------
      case "registerNewStudentWithEmailOtp":
      case "registerNewStudentWithOtp":
      case "registerOrLoginWithPhone": {
        const email = String(params.email || "").trim().toLowerCase();
        const phone = String(params.phone || "").replace(/[^0-9]/g, "");
        const rawPassword = String(params.password || "").trim();

        if (email && !email.includes("@")) return { success: false, error: "Please enter a valid email address." };
        if (!email && phone.length !== 10) return { success: false, error: "Please provide a valid email or 10-digit mobile number." };
        if (!rawPassword || rawPassword.length < 5) {
          return { success: false, error: "Please choose a password with at least 5 characters." };
        }

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        let existing = students.find(s => {
          const sContact = String(s.emailPhone || s.email || s.phone || "").trim().toLowerCase();
          const sPhone = sContact.replace(/[^0-9]/g, "");
          return (email && sContact.includes(email)) || (phone && (sPhone.includes(phone) || (sPhone.length >= 10 && phone.includes(sPhone.slice(-10)))));
        });

        if (existing) {
          return {
            success: false,
            error: `An account already exists for ${email || phone}! User ID: '${existing.userId}'. Please log in with your credentials.`
          };
        }

        const newName = (params.studentName || "").trim() || "Student Candidate";
        const newBatch = (params.classBatch || "").trim() || "General Batch";
        const randomId = Math.floor(1000 + Math.random() * 9000).toString();
        const newRoll = (params.rollNumber || "").trim() || ("BIR-" + (phone ? phone.slice(-4) : randomId));
        const newUserId = "STD" + (phone ? phone.slice(-4) : randomId);

        const newStudent = {
          userId: newUserId,
          password: rawPassword,
          studentName: newName,
          rollNumber: newRoll,
          classBatch: newBatch,
          emailPhone: email || phone,
          membershipType: "Free",
          status: "Active",
          createdAt: new Date().toISOString()
        };

        students.unshift(newStudent);
        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);

        const safeStudent = { ...newStudent };
        delete safeStudent.password;
        const token = "mock_stu_token_" + Date.now();
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.STUDENT_AUTH, token);
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.CURRENT_STUDENT, JSON.stringify(safeStudent));

        return { 
          success: true, 
          student: safeStudent, 
          token, 
          message: `Registration successful! Your User ID is ${safeStudent.userId}. You can now log in anytime using this User ID, your email, and your password.` 
        };
      }

      case "studentLogin": {
        const { userId, password } = params;
        if (!userId || !password) return { success: false, error: "Please enter both User ID / Email / Mobile and Password." };

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const cleanInput = String(userId).trim().toLowerCase();
        const cleanDigits = cleanInput.replace(/[^0-9]/g, "");

        const student = students.find(s => {
          const sUid = String(s.userId || "").toLowerCase();
          const sContact = String(s.emailPhone || s.email || s.phone || "").toLowerCase();
          const sPhone = sContact.replace(/[^0-9]/g, "");
          return sUid === cleanInput || sContact === cleanInput || sContact.includes(cleanInput) || (cleanDigits.length >= 10 && sPhone.includes(cleanDigits.slice(-10)));
        });

        if (!student) return { success: false, error: `Student account '${userId}' not found. If new candidate, please Register first.` };
        if (student.password !== String(password).trim()) return { success: false, error: "Incorrect password. Please verify your credentials." };
        if (student.status !== "Active") return { success: false, error: "Your student account is deactivated. Please contact your instructor." };

        const token = "mock_student_token_" + Date.now();
        const safeStudent = { ...student, membershipType: normalizePaidFree(student.membershipType) };
        delete safeStudent.password;

        sessionStorage.setItem(CONFIG.STORAGE_KEYS.STUDENT_AUTH, token);
        sessionStorage.setItem(CONFIG.STORAGE_KEYS.CURRENT_STUDENT, JSON.stringify(safeStudent));

        return {
          success: true,
          token,
          student: safeStudent,
          message: `Login successful! Welcome, ${student.studentName}`
        };
      }

      case "requestPasswordChangeOtp": {
        const { userId, currentPassword } = params;
        if (!userId || !currentPassword) {
          return { success: false, error: "Please enter your current password." };
        }

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const student = students.find(s => s.userId.toLowerCase() === String(userId).trim().toLowerCase());

        if (!student) return { success: false, error: "Student account not found." };
        if (student.password !== String(currentPassword).trim()) {
          return { success: false, error: "Incorrect current password. Please enter the password you currently use to log in." };
        }

        const otp = String(Math.floor(100000 + Math.random() * 900000));
        sessionStorage.setItem("MOCK_OTP_" + userId.toLowerCase(), JSON.stringify({
          otp,
          timestamp: Date.now(),
          expiresAt: Date.now() + 10 * 60 * 1000
        }));

        let masked = "registered profile contact";
        if (student.emailPhone) {
          if (student.emailPhone.includes("@")) {
            const [p1, p2] = student.emailPhone.split("@");
            masked = p1.substring(0, 2) + "***@" + p2;
          } else {
            masked = student.emailPhone.substring(0, 3) + "****" + student.emailPhone.slice(-2);
          }
        }

        return {
          success: true,
          otp,
          maskedContact: masked,
          message: "Verification OTP generated successfully."
        };
      }

      case "verifyOtpAndChangePassword": {
        const { userId, currentPassword, newPassword, otp } = params;
        if (!userId || !currentPassword || !newPassword || !otp) {
          return { success: false, error: "Current Password, New Password, and 6-digit OTP are required." };
        }

        if (String(newPassword).trim().length < 5) {
          return { success: false, error: "New password must be at least 5 characters long." };
        }

        if (String(newPassword).trim() === String(currentPassword).trim()) {
          return { success: false, error: "New password cannot be the same as your current password." };
        }

        const storedOtpRaw = sessionStorage.getItem("MOCK_OTP_" + userId.toLowerCase());
        if (!storedOtpRaw) {
          return { success: false, error: "No active OTP request found. Please click 'Request OTP' first." };
        }

        const storedOtpData = JSON.parse(storedOtpRaw);
        if (Date.now() > storedOtpData.expiresAt) {
          return { success: false, error: "OTP has expired. Please request a new OTP." };
        }

        if (String(storedOtpData.otp).trim() !== String(otp).trim()) {
          return { success: false, error: "Invalid OTP code. Please enter the correct 6-digit code." };
        }

        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const student = students.find(s => s.userId.toLowerCase() === String(userId).trim().toLowerCase());
        if (!student) return { success: false, error: "Student account not found." };
        if (student.password !== String(currentPassword).trim()) {
          return { success: false, error: "Current password does not match." };
        }

        student.password = String(newPassword).trim();
        this.setStorage(CONFIG.STORAGE_KEYS.STUDENTS, students);
        sessionStorage.removeItem("MOCK_OTP_" + userId.toLowerCase());

        return {
          success: true,
          message: "Your password has been changed successfully! Please use your new password next time you log in."
        };
      }

      case "getStudentDashboard": {
        const { userId } = params;
        if (!userId) return { success: false, error: "Missing userId" };

        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS).map(e => ({
          ...e,
          accessType: normalizePaidFree(e.accessType)
        }));
        const questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS);
        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
        const studentRow = students.find(s => s.userId && s.userId.toLowerCase() === userId.toLowerCase());
        const studentMembership = studentRow ? normalizePaidFree(studentRow.membershipType) : "Free";

        const subsByExam = {};
        responses.forEach(r => {
          if (!subsByExam[r.examId]) subsByExam[r.examId] = [];
          subsByExam[r.examId].push(r);
        });

        exams.forEach(ex => {
          ex.totalQuestions = questions.filter(q => q.examId === ex.examId).length;
          ex.totalParticipants = (subsByExam[ex.examId] || []).length;
        });

        const mySubmissions = responses
          .filter(r => (r.userId && r.userId.toLowerCase() === userId.toLowerCase()) || 
                       (r.rollNumber && r.rollNumber.toLowerCase() === userId.toLowerCase()))
          .map(r => {
            const ex = exams.find(e => e.examId === r.examId) || {};
            const totalQ = (r.correctAnswers || 0) + (r.incorrectAnswers || 0) + (r.unanswered || 0);
            const marksPerQ = Number(ex.marksPerQuestion) || 1;
            const totalMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(ex.totalMarks) || 100);
            const marksObtained = r.marksObtained ?? 0;
            const percentage = r.percentage ?? (totalMarks > 0 ? Math.round((marksObtained / totalMarks) * 10000) / 100 : 0);
            const { rank, totalParticipants } = computeExamRankStats(subsByExam[r.examId] || [], r);
            return {
              submissionId: r.submissionId,
              examId: r.examId,
              examName: ex.examName || "Examination",
              subject: ex.subject || "General",
              submissionDate: r.submissionDate,
              correctAnswers: r.correctAnswers || 0,
              incorrectAnswers: r.incorrectAnswers || 0,
              unanswered: r.unanswered || 0,
              totalQuestions: totalQ,
              marksObtained,
              totalMarks,
              percentage,
              rank,
              totalParticipants,
              resultPublished: !!ex.resultPublished,
              showAnswerKey: !!ex.showAnswerKey
            };
          });

        return {
          success: true,
          exams: exams.filter(e => e.status === "Active"),
          submissions: mySubmissions,
          membershipType: studentMembership
        };
      }

      // ------------------------------------------
      // EXAMS & QUESTIONS MANAGEMENT
      // ------------------------------------------
      case "getExams": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS);
        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        
        exams.forEach(ex => {
          ex.accessType = normalizePaidFree(ex.accessType);
          ex.totalQuestions = questions.filter(q => q.examId === ex.examId).length;
          ex.totalSubmissions = responses.filter(r => r.examId === ex.examId).length;
        });
        
        return { success: true, exams, isMock: true };
      }
      
      case "createExam": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const accessType = normalizePaidFree(params.accessType);
        const newExam = {
          examId: params.examId || "EXAM-" + Math.random().toString(36).substr(2, 6).toUpperCase(),
          examName: params.examName || "Untitled Examination",
          subject: params.subject || "General",
          duration: Number(params.duration) || 30,
          totalMarks: Number(params.totalMarks) || 100,
          marksPerQuestion: Number(params.marksPerQuestion) || 1,
          negativeMarking: Number(params.negativeMarking) || 0,
          accessType: accessType,
          status: params.status || "Active",
          resultPublished: params.resultPublished === true || params.resultPublished === "Yes",
          showAnswerKey: params.showAnswerKey === true || params.showAnswerKey === "Yes",
          startTime: params.startTime || "",
          endTime: params.endTime || "",
          createdAt: new Date().toISOString()
        };
        exams.unshift(newExam);
        this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        return { success: true, examId: newExam.examId, message: `${accessType} exam created successfully!` };
      }
      
      case "saveQuestions": {
        const { examId, questions } = params;
        if (!examId || !questions || !questions.length) {
          return { success: false, error: "No questions provided." };
        }
        
        let allQuestions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS);
        allQuestions = allQuestions.filter(q => q.examId !== examId);
        
        const batchTag = Date.now().toString(36).slice(-4);
        const prepared = questions.map((q, idx) => ({
          questionId: `${examId}_Q_${idx + 1}_${batchTag}_${Math.random().toString(36).substr(2, 3)}`,
          examId: examId,
          question: q.question,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctAnswer: String(q.correctAnswer).trim().toUpperCase()
        }));
        
        allQuestions.push(...prepared);
        this.setStorage(CONFIG.STORAGE_KEYS.QUESTIONS, allQuestions);
        
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const targetExam = exams.find(e => e.examId === examId);
        if (targetExam) {
          targetExam.totalMarks = prepared.length * (targetExam.marksPerQuestion || 1);
          this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        }
        
        return { success: true, count: prepared.length, message: `Saved ${prepared.length} questions successfully!` };
      }
      
      case "updateExamStatus": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const target = exams.find(e => e.examId === params.examId);
        if (!target) return { success: false, error: "Exam not found" };
        target.status = params.status;
        this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        return { success: true, message: `Exam status changed to ${params.status}` };
      }

      case "updateExamAccess": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const target = exams.find(e => e.examId === params.examId);
        if (!target) return { success: false, error: "Exam not found" };
        target.accessType = normalizePaidFree(params.accessType);
        this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        return { success: true, accessType: target.accessType, message: `Exam category updated to ${target.accessType}!` };
      }
      
      case "publishResults": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const target = exams.find(e => e.examId === params.examId);
        if (!target) return { success: false, error: "Exam not found" };
        
        target.resultPublished = (params.publish === true || params.publish === "true" || params.publish === "Yes");
        if (typeof params.showAnswerKey !== "undefined") {
          target.showAnswerKey = (params.showAnswerKey === true || params.showAnswerKey === "true" || params.showAnswerKey === "Yes");
        }
        
        this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        return { 
          success: true, 
          published: target.resultPublished,
          message: target.resultPublished ? "Results published successfully!" : "Results unpublished (draft mode)." 
        };
      }
      
      case "deleteExam": {
        let exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        let questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS);
        let responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        
        exams = exams.filter(e => e.examId !== params.examId);
        questions = questions.filter(q => q.examId !== params.examId);
        responses = responses.filter(r => r.examId !== params.examId);
        
        this.setStorage(CONFIG.STORAGE_KEYS.EXAMS, exams);
        this.setStorage(CONFIG.STORAGE_KEYS.QUESTIONS, questions);
        this.setStorage(CONFIG.STORAGE_KEYS.RESPONSES, responses);
        
        return { success: true, message: "Exam and related records deleted." };
      }
      
      case "getExamForStudent": {
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const target = exams.find(e => e.examId === params.examId);
        if (!target) return { success: false, error: "Examination not found." };
        if (target.status !== "Active") return { success: false, error: "This examination is currently inactive or closed." };

        const accessType = normalizePaidFree(target.accessType);
        if (accessType === "Paid") {
          const students = this.getStorage(CONFIG.STORAGE_KEYS.STUDENTS);
          const stu = params.userId ? students.find(s => s.userId.toLowerCase() === String(params.userId).trim().toLowerCase()) : null;
          if (!stu || normalizePaidFree(stu.membershipType) !== "Paid") {
            return {
              success: false,
              locked: true,
              accessType: "Paid",
              examName: target.examName,
              error: `🔒 '${target.examName}' is a Paid Test available only for Paid students.`
            };
          }
        }
        
        const allQuestions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS);
        const examQuestions = allQuestions.filter(q => q.examId === params.examId);
        
        if (examQuestions.length === 0) {
          return { success: false, error: "No questions uploaded for this exam yet." };
        }
        
        // STRICT SECURITY: Remove correct answer before sending to student
        const sanitized = examQuestions.map(q => ({
          questionId: q.questionId,
          question: q.question,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD
        }));
        
        return {
          success: true,
          exam: target,
          totalQuestions: sanitized.length,
          questions: sanitized
        };
      }
      
      case "submitExam": {
        const { examId, userId, studentName, rollNumber, institution, answers = {} } = params;
        if (!examId || !studentName) {
          return { success: false, error: "Missing required student details or Exam ID." };
        }
        
        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        
        // Prevent duplicate submissions
        if (userId || rollNumber) {
          const duplicate = responses.find(r => 
            r.examId === examId && (
              (userId && r.userId && r.userId.toLowerCase() === userId.trim().toLowerCase()) ||
              (rollNumber && r.rollNumber && r.rollNumber.toLowerCase() === rollNumber.trim().toLowerCase())
            )
          );
          if (duplicate) {
            return { success: false, error: "You have already submitted this examination! Duplicate attempts are not allowed." };
          }
        }
        
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const exam = exams.find(e => e.examId === examId) || {};
        const marksPerQ = Number(exam.marksPerQuestion) || 1;
        const negMark = Number(exam.negativeMarking) || 0;
        
        const questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS).filter(q => q.examId === examId);
        
        let correctCount = 0;
        let incorrectCount = 0;
        let unansweredCount = 0;
        
        questions.forEach(q => {
          const studentChoice = answers[q.questionId];
          if (!studentChoice || String(studentChoice).trim() === "") {
            unansweredCount++;
          } else if (String(studentChoice).trim().toUpperCase() === String(q.correctAnswer).trim().toUpperCase()) {
            correctCount++;
          } else {
            incorrectCount++;
          }
        });
        
        const rawMarks = (correctCount * marksPerQ) - (incorrectCount * negMark);
        const maxMarks = Math.round((questions.length * marksPerQ) * 100) / 100;
        const marksObtained = Math.max(0, Math.round(rawMarks * 100) / 100);
        const percentage = maxMarks > 0 ? Math.round((marksObtained / maxMarks) * 10000) / 100 : 0;
        
        const submissionId = "BIR-" + new Date().getFullYear() + "-" + Math.random().toString(36).substr(2, 6).toUpperCase();
        const submissionDate = new Date().toLocaleString();
        
        const record = {
          submissionId,
          examId,
          userId: userId || "",
          studentName,
          rollNumber: rollNumber || "",
          institution: institution || "",
          submissionDate,
          studentAnswers: answers,
          correctAnswers: correctCount,
          incorrectAnswers: incorrectCount,
          unanswered: unansweredCount,
          marksObtained,
          totalMarks: maxMarks,
          percentage,
          status: "Submitted"
        };
        
        responses.push(record);
        this.setStorage(CONFIG.STORAGE_KEYS.RESPONSES, responses);
        const { rank, totalParticipants } = computeExamRankStats(responses.filter(r => r.examId === examId), record);
        
        return {
          success: true,
          submissionId,
          studentName,
          examName: exam.examName || "Examination",
          submissionDate,
          correctAnswers: correctCount,
          incorrectAnswers: incorrectCount,
          unanswered: unansweredCount,
          totalQuestions: questions.length,
          marksObtained,
          totalMarks: maxMarks,
          percentage,
          rank,
          totalParticipants,
          resultPublished: !!exam.resultPublished,
          message: "Your examination has been submitted successfully."
        };
      }
      
      case "getExamSubmissions": {
        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const ex = exams.find(e => e.examId === params.examId) || {};
        const marksPerQ = Number(ex.marksPerQuestion) || 1;
        const examSubmissions = responses
          .filter(r => r.examId === params.examId)
          .map(r => {
            const totalQ = (r.correctAnswers || 0) + (r.incorrectAnswers || 0) + (r.unanswered || 0);
            const totalMarks = totalQ > 0 ? Math.round(totalQ * marksPerQ * 100) / 100 : (Number(ex.totalMarks) || 100);
            return { ...r, totalMarks };
          });
        return { success: true, submissions: examSubmissions };
      }
      
      case "checkStudentResult": {
        const { examId, query } = params;
        const exams = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS);
        const exam = exams.find(e => e.examId === examId);
        
        if (!exam) return { success: false, error: "Examination not found." };
        
        if (!exam.resultPublished) {
          return {
            success: false,
            published: false,
            message: `Results for '${exam.examName}' have not been published yet. Please check back later after the teacher publishes the results.`
          };
        }
        
        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        const record = responses.find(r => 
          r.examId === examId && 
          (r.submissionId.toLowerCase() === query.toLowerCase() || 
           (r.userId && r.userId.toLowerCase() === query.toLowerCase()) ||
           (r.rollNumber && r.rollNumber.toLowerCase() === query.toLowerCase()))
        );
        
        if (!record) {
          return { 
            success: false, 
            error: `No submission found for '${query}' in this examination. Please verify your User ID or Reference Code.` 
          };
        }
        
        const examSubs = responses.filter(r => r.examId === examId);
        const { rank, totalParticipants } = computeExamRankStats(examSubs, record);

        const result = {
          success: true,
          published: true,
          submissionId: record.submissionId,
          examId: record.examId,
          userId: record.userId,
          examName: exam.examName,
          subject: exam.subject,
          studentName: record.studentName,
          rollNumber: record.rollNumber,
          institution: record.institution,
          submissionDate: record.submissionDate,
          correctAnswers: record.correctAnswers,
          incorrectAnswers: record.incorrectAnswers,
          unanswered: record.unanswered,
          totalQuestions: record.correctAnswers + record.incorrectAnswers + record.unanswered,
          marksObtained: record.marksObtained,
          totalMarks: exam.totalMarks,
          percentage: record.percentage,
          rank,
          totalParticipants,
          status: "Evaluated",
          showAnswerKey: exam.showAnswerKey
        };
        
        if (exam.showAnswerKey) {
          const questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS).filter(q => q.examId === examId);
          result.questionsDetail = questions.map(q => {
            const studentChoice = record.studentAnswers[q.questionId] || "Not Attempted";
            return {
              questionId: q.questionId,
              question: q.question,
              optionA: q.optionA,
              optionB: q.optionB,
              optionC: q.optionC,
              optionD: q.optionD,
              studentAnswer: studentChoice,
              correctAnswer: q.correctAnswer,
              isCorrect: studentChoice === q.correctAnswer
            };
          });
        }
        
        return result;
      }

      case "getSubmittedAnswerKey": {
        const { examId, userId, submissionId } = params;
        if (!examId) return { success: false, error: "Examination ID is required." };

        const uid = String(userId || "").trim().toLowerCase();
        const subId = String(submissionId || "").trim().toLowerCase();
        if (!uid && !subId) {
          return { success: false, error: "Student verification required to view answer key." };
        }

        const responses = this.getStorage(CONFIG.STORAGE_KEYS.RESPONSES);
        const matched = responses.find(r =>
          r.examId === examId && (
            (subId && String(r.submissionId || "").trim().toLowerCase() === subId) ||
            (uid && String(r.userId || "").trim().toLowerCase() === uid) ||
            (uid && String(r.rollNumber || "").trim().toLowerCase() === uid)
          )
        );

        if (!matched) {
          return { success: false, error: "Answer key is only available after you submit this examination." };
        }

        const exam = this.getStorage(CONFIG.STORAGE_KEYS.EXAMS).find(e => e.examId === examId);
        if (!exam) return { success: false, error: "Examination not found." };

        const questions = this.getStorage(CONFIG.STORAGE_KEYS.QUESTIONS).filter(q => q.examId === examId);
        if (!questions.length) return { success: false, error: "No questions found for this examination." };

        return buildSubmittedAnswerKeyPayload({
          exam,
          questions,
          submission: matched,
          rankStats: computeExamRankStats(responses.filter(r => r.examId === examId), matched)
        });
      }
      
      default:
        return { success: false, error: "Unknown action in mock backend: " + action };
    }
  }
};

// ==========================================
// EXCEL & CSV QUESTION PARSER
// ==========================================

const QuestionParser = {
  async parseFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          if (typeof XLSX === "undefined") {
            throw new Error("SheetJS (XLSX) library is loading. Please try again.");
          }
          
          const workbook = XLSX.read(data, { type: "array" });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          if (!rows || rows.length < 2) {
            resolve({ success: false, error: "The uploaded file is empty or missing question rows." });
            return;
          }
          
          const parsedResult = this.validateAndNormalizeRows(rows);
          resolve(parsedResult);
        } catch (err) {
          reject(err);
        }
      };
      
      reader.onerror = (err) => reject(err);
      reader.readAsArrayBuffer(file);
    });
  },

  validateAndNormalizeRows(rows) {
    const rawHeaders = rows[0].map(h => String(h || "").trim().toLowerCase());
    
    let qIdx = rawHeaders.findIndex(h => h.includes("question"));
    let aIdx = rawHeaders.findIndex(h => h === "option a" || h === "optiona" || h === "a" || h === "opt a");
    let bIdx = rawHeaders.findIndex(h => h === "option b" || h === "optionb" || h === "b" || h === "opt b");
    let cIdx = rawHeaders.findIndex(h => h === "option c" || h === "optionc" || h === "c" || h === "opt c");
    let dIdx = rawHeaders.findIndex(h => h === "option d" || h === "optiond" || h === "d" || h === "opt d");
    let ansIdx = rawHeaders.findIndex(h => h.includes("answer") || h.includes("correct") || h === "key");
    
    if (qIdx === -1 && rows[0].length >= 6) {
      qIdx = 0; aIdx = 1; bIdx = 2; cIdx = 3; dIdx = 4; ansIdx = 5;
    }
    
    if (qIdx === -1 || aIdx === -1 || bIdx === -1 || cIdx === -1 || dIdx === -1 || ansIdx === -1) {
      return {
        success: false,
        error: "Invalid format. Columns must include: Question, Option A, Option B, Option C, Option D, and Correct Answer."
      };
    }
    
    const validQuestions = [];
    const errors = [];
    
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0 || !row[qIdx]) continue;
      
      const questionText = String(row[qIdx] || "").trim();
      const optA = String(row[aIdx] || "").trim();
      const optB = String(row[bIdx] || "").trim();
      const optC = String(row[cIdx] || "").trim();
      const optD = String(row[dIdx] || "").trim();
      let rawAns = String(row[ansIdx] || "").trim().toUpperCase();
      
      if (rawAns === "1") rawAns = "A";
      if (rawAns === "2") rawAns = "B";
      if (rawAns === "3") rawAns = "C";
      if (rawAns === "4") rawAns = "D";
      
      const rowErrors = [];
      if (!questionText) rowErrors.push("Question is empty");
      if (!optA) rowErrors.push("Option A is missing");
      if (!optB) rowErrors.push("Option B is missing");
      if (!optC) rowErrors.push("Option C is missing");
      if (!optD) rowErrors.push("Option D is missing");
      if (!["A", "B", "C", "D"].includes(rawAns)) {
        rowErrors.push(`Invalid answer '${rawAns}' (must be A, B, C, or D)`);
      }
      
      if (rowErrors.length > 0) {
        errors.push({ rowNumber: i + 1, errors: rowErrors, question: questionText });
      } else {
        validQuestions.push({
          questionId: `Q_${i}_${Math.random().toString(36).substr(2, 4)}`,
          question: questionText,
          optionA: optA,
          optionB: optB,
          optionC: optC,
          optionD: optD,
          correctAnswer: rawAns
        });
      }
    }
    
    return {
      success: validQuestions.length > 0,
      totalRows: rows.length - 1,
      validQuestions,
      errors
    };
  }
};

// ==========================================
// EXCEL & CSV STUDENT ACCOUNTS PARSER
// ==========================================

const StudentParser = {
  async parseFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          if (typeof XLSX === "undefined") {
            throw new Error("SheetJS library is loading. Please try again.");
          }
          
          const workbook = XLSX.read(data, { type: "array" });
          const worksheet = workbook.Sheets[workbook.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          if (!rows || rows.length < 2) {
            resolve({ success: false, error: "The uploaded file is empty or does not contain student rows." });
            return;
          }
          
          const parsed = this.validateAndNormalizeRows(rows);
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      };
      
      reader.onerror = (err) => reject(err);
      reader.readAsArrayBuffer(file);
    });
  },

  validateAndNormalizeRows(rows) {
    const rawHeaders = rows[0].map(h => String(h || "").trim().toLowerCase());
    
    let uIdx = rawHeaders.findIndex(h => h.includes("user") || h.includes("userid") || h.includes("id") || h.includes("username"));
    let pIdx = rawHeaders.findIndex(h => h.includes("pass") || h.includes("password"));
    let nIdx = rawHeaders.findIndex(h => h.includes("name") || h.includes("student"));
    let rIdx = rawHeaders.findIndex(h => h.includes("roll") || h.includes("reg"));
    let cIdx = rawHeaders.findIndex(h => h.includes("class") || h.includes("batch"));
    let eIdx = rawHeaders.findIndex(h => h.includes("email") || h.includes("phone") || h.includes("contact"));
    let mIdx = rawHeaders.findIndex(h => h.includes("member") || h.includes("plan") || h.includes("paid") || h.includes("type") || h.includes("category"));
    
    // Fallback indices
    if (uIdx === -1 && rows[0].length >= 3) {
      uIdx = 0; pIdx = 1; nIdx = 2; rIdx = 3; cIdx = 4;
    }
    
    if (uIdx === -1 || nIdx === -1) {
      return {
        success: false,
        error: "Columns must include at least: 'User ID' and 'Student Name'."
      };
    }
    
    const validStudents = [];
    const errors = [];
    
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0 || !row[uIdx]) continue;
      
      const userId = String(row[uIdx] || "").trim();
      const password = pIdx !== -1 && row[pIdx] ? String(row[pIdx]).trim() : "bir123";
      const studentName = String(row[nIdx] || "").trim();
      const rollNumber = rIdx !== -1 && row[rIdx] ? String(row[rIdx]).trim() : userId;
      const classBatch = cIdx !== -1 && row[cIdx] ? String(row[cIdx]).trim() : "General";
      const emailPhone = eIdx !== -1 && row[eIdx] ? String(row[eIdx]).trim() : "";
      const membershipType = mIdx !== -1 && row[mIdx] ? normalizePaidFree(row[mIdx]) : "Free";
      
      const rowErrors = [];
      if (!userId) rowErrors.push("User ID is missing");
      if (!studentName) rowErrors.push("Student Name is missing");
      
      if (rowErrors.length > 0) {
        errors.push({ rowNumber: i + 1, errors: rowErrors });
      } else {
        validStudents.push({
          userId,
          password: password || "bir123",
          studentName,
          rollNumber,
          classBatch,
          emailPhone,
          membershipType,
          status: "Active"
        });
      }
    }
    
    return {
      success: validStudents.length > 0,
      totalRows: rows.length - 1,
      validStudents,
      errors
    };
  }
};

// ==========================================
// TEMPLATES & EXPORT UTILITIES
// ==========================================

function downloadSampleTemplate(format = "xlsx") {
  const sampleData = [
    ["Question", "Option A", "Option B", "Option C", "Option D", "Correct Answer"],
    [
      "Who was the first President of Independent India?",
      "Dr. B. R. Ambedkar",
      "Dr. Rajendra Prasad",
      "Pandit Jawaharlal Nehru",
      "Sardar Vallabhbhai Patel",
      "B"
    ],
    [
      "What is the chemical formula for water?",
      "CO2",
      "NaCl",
      "H2O",
      "O2",
      "C"
    ],
    [
      "Which planet is known as the Red Planet?",
      "Venus",
      "Mars",
      "Jupiter",
      "Saturn",
      "B"
    ]
  ];

  if (format === "csv") {
    let csvContent = "data:text/csv;charset=utf-8," + 
      sampleData.map(e => e.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "bir_academy_sample_questions.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    if (typeof XLSX === "undefined") {
      showToast("SheetJS library loading... please wait a moment.", "warning");
      return;
    }
    const ws = XLSX.utils.aoa_to_sheet(sampleData);
    ws["!cols"] = [{ wch: 45 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 15 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Questions");
    XLSX.writeFile(wb, "bir_academy_sample_questions.xlsx");
  }
  
  showToast(`Sample question template (${format.toUpperCase()}) downloaded!`, "success");
}

function downloadSampleStudentTemplate(format = "xlsx") {
  const sampleData = [
    ["User ID", "Password", "Student Name", "Roll Number", "Class / Batch", "Email / Phone", "Membership"],
    ["STD101", "bir123", "Rahul Sharma", "BIR-2026-01", "Batch A - UPSC Foundation", "rahul@example.com", "Free"],
    ["STD102", "bir123", "Priya Patel", "BIR-2026-02", "Batch A - UPSC Foundation", "priya@example.com", "Paid"],
    ["STD103", "bir123", "Amit Kumar", "BIR-2026-03", "Batch B - State PSC", "amit@example.com", "Free"]
  ];

  if (format === "csv") {
    let csvContent = "data:text/csv;charset=utf-8," + 
      sampleData.map(e => e.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "bir_academy_sample_students.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    if (typeof XLSX === "undefined") {
      showToast("SheetJS library loading... please wait a moment.", "warning");
      return;
    }
    const ws = XLSX.utils.aoa_to_sheet(sampleData);
    ws["!cols"] = [{ wch: 15 }, { wch: 15 }, { wch: 25 }, { wch: 18 }, { wch: 30 }, { wch: 25 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "bir_academy_sample_students.xlsx");
  }
  
  showToast(`Sample student import template (${format.toUpperCase()}) downloaded!`, "success");
}

function exportStudentsList(students, format = "xlsx") {
  if (!students || students.length === 0) {
    showToast("No student accounts to export.", "warning");
    return;
  }

  const headers = ["User ID", "Password", "Student Name", "Roll Number", "Class / Batch", "Email / Phone", "Membership", "Status", "Created At"];
  const rows = students.map(s => [
    s.userId, s.password, s.studentName, s.rollNumber || "N/A", s.classBatch || "General", s.emailPhone || "N/A", normalizePaidFree(s.membershipType), s.status || "Active", s.createdAt || ""
  ]);

  const fullData = [headers, ...rows];

  if (format === "csv") {
    let csvContent = "data:text/csv;charset=utf-8," + 
      fullData.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "bir_academy_student_credentials.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    if (typeof XLSX === "undefined") {
      showToast("SheetJS library loading... please wait.", "warning");
      return;
    }
    const ws = XLSX.utils.aoa_to_sheet(fullData);
    ws["!cols"] = [{ wch: 15 }, { wch: 15 }, { wch: 25 }, { wch: 18 }, { wch: 25 }, { wch: 22 }, { wch: 12 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "bir_academy_student_credentials.xlsx");
  }

  showToast(`Student credentials exported as ${format.toUpperCase()}!`, "success");
}

function exportSubmissions(submissions, examName, format = "xlsx") {
  if (!submissions || submissions.length === 0) {
    showToast("No student submissions to export.", "warning");
    return;
  }
  
  const headers = [
    "Submission ID", "Student Name", "Roll Number", "User ID", "Institution", 
    "Submission Date", "Total Questions", "Correct Answers", 
    "Incorrect Answers", "Unanswered", "Marks Obtained", "Percentage (%)", "Status"
  ];
  
  const dataRows = submissions.map(s => [
    s.submissionId,
    s.studentName,
    s.rollNumber || "N/A",
    s.userId || "N/A",
    s.institution || "N/A",
    s.submissionDate,
    (s.correctAnswers + s.incorrectAnswers + s.unanswered),
    s.correctAnswers,
    s.incorrectAnswers,
    s.unanswered,
    s.marksObtained,
    s.percentage + "%",
    s.status
  ]);
  
  const fullData = [headers, ...dataRows];
  const safeName = (examName || "Examination_Results").replace(/[^a-zA-Z0-9_-]/g, "_");
  
  if (format === "csv") {
    let csvContent = "data:text/csv;charset=utf-8," + 
      fullData.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `${safeName}_results.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    if (typeof XLSX === "undefined") {
      showToast("SheetJS library is loading, please try again in a moment.", "warning");
      return;
    }
    const ws = XLSX.utils.aoa_to_sheet(fullData);
    ws["!cols"] = [
      { wch: 18 }, { wch: 22 }, { wch: 15 }, { wch: 15 }, { wch: 20 },
      { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
      { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 12 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Results");
    XLSX.writeFile(wb, `${safeName}_results.xlsx`);
  }
  
  showToast(`Results exported as ${format.toUpperCase()} successfully!`, "success");
}

function formatAnswerKeyTextWithBreaks(text) {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

function buildAnswerKeyHtml(data) {
  const questionsHtml = (data.answerKey || []).map(item => {
    const badgeColor = item.status === "Correct"
      ? { bg: "#dcfce7", border: "#86efac", text: "#166534", label: "✓ Correct" }
      : item.status === "Incorrect"
        ? { bg: "#fee2e2", border: "#fca5a5", text: "#991b1b", label: "✗ Incorrect" }
        : { bg: "#f1f5f9", border: "#cbd5e1", text: "#475569", label: "— Not Attempted" };

    const opts = [
      { key: "A", text: item.optionA },
      { key: "B", text: item.optionB },
      { key: "C", text: item.optionC },
      { key: "D", text: item.optionD }
    ];

    const optsHtml = opts.map(o => {
      const isRight = item.correctAnswer === o.key;
      const isPicked = item.studentAnswer === o.key;
      let bg = "#ffffff";
      let border = "#e2e8f0";
      let tag = "";
      if (isRight) {
        bg = "#ecfdf5";
        border = "#10b981";
        tag = ` <strong style="color:#047857; font-size:0.8rem;">[✓ Correct Answer]</strong>`;
      } else if (isPicked && !isRight) {
        bg = "#fef2f2";
        border = "#ef4444";
        tag = ` <strong style="color:#b91c1c; font-size:0.8rem;">[✗ Your Answer]</strong>`;
      }
      if (isRight && isPicked) {
        tag = ` <strong style="color:#047857; font-size:0.8rem;">[✓ Correct &amp; Your Answer]</strong>`;
      }
      return `
        <div style="padding:7px 10px; margin-bottom:6px; border:1px solid ${border}; background:${bg}; border-radius:6px; font-size:0.9rem; line-height:1.45; color:#0f172a;">
          <strong>(${o.key})</strong> ${formatAnswerKeyTextWithBreaks(o.text)}${tag}
        </div>
      `;
    }).join("");

    return `
      <div style="border:1px solid #cbd5e1; border-radius:8px; padding:12px 14px; margin-bottom:12px; background:#ffffff;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; border-bottom:1px solid #f1f5f9; padding-bottom:6px;">
          <strong style="font-size:0.95rem; color:#1e3a8a;">Question ${item.index}</strong>
          <span style="padding:2px 10px; border-radius:999px; font-size:0.78rem; font-weight:700; background:${badgeColor.bg}; border:1px solid ${badgeColor.border}; color:${badgeColor.text};">
            ${badgeColor.label}
          </span>
        </div>
        <div style="font-size:0.95rem; font-weight:600; color:#0f172a; line-height:1.5; margin-bottom:10px;">
          ${formatAnswerKeyTextWithBreaks(item.question)}
        </div>
        <div>${optsHtml}</div>
        <div style="margin-top:6px; font-size:0.82rem; color:#475569; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
          <span>Your Answer: <strong>${item.studentAnswer === "Not Attempted" ? "Not Attempted" : "Option " + escapeHtml(item.studentAnswer)}</strong></span>
          <span>Correct Answer: <strong style="color:#047857;">Option ${escapeHtml(item.correctAnswer)}</strong></span>
        </div>
      </div>
    `;
  }).join("");

  return `
    <div>
      <div style="border-bottom:2px solid #1e3a8a; padding-bottom:10px; margin-bottom:12px;">
        <div style="font-size:0.75rem; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#2563eb; margin-bottom:4px;">
          Official Answer Key
        </div>
        <h3 style="margin:0 0 4px 0; font-size:1.2rem; color:#0f172a;">${escapeHtml(data.examName)}</h3>
        <div style="font-size:0.85rem; color:#475569;">
          Subject: <strong>${escapeHtml(data.subject)}</strong> &nbsp;|&nbsp;
          Exam ID: <strong>${escapeHtml(data.examId)}</strong> &nbsp;|&nbsp;
          Scoring: <strong>+${data.marksPerQuestion} / -${data.negativeMarking}</strong>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px; margin-bottom:12px; font-size:0.85rem; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:10px;">
        <div>Candidate: <strong>${escapeHtml(data.studentName)}</strong></div>
        <div>User ID / Roll: <strong>${escapeHtml(data.userId || data.rollNumber)}</strong></div>
        <div>Reference ID: <strong>${escapeHtml(data.submissionId)}</strong></div>
        <div>Submitted: <strong>${escapeHtml(data.submissionDate)}</strong></div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(115px, 1fr)); gap:8px; margin-bottom:14px; text-align:center;">
        <div style="padding:8px; border:1px solid #bfdbfe; background:#eff6ff; border-radius:6px;">
          <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#1e40af;">Obtained Marks</div>
          <div style="font-size:1rem; font-weight:800; color:#0f172a;">${data.marksObtained} / ${data.totalMarks}</div>
        </div>
        <div style="padding:8px; border:1px solid #a7f3d0; background:#ecfdf5; border-radius:6px;">
          <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#065f46;">Percentage</div>
          <div style="font-size:1rem; font-weight:800; color:#059669;">${data.percentage}%</div>
        </div>
        <div style="padding:8px; border:1px solid #ddd6fe; background:#f5f3ff; border-radius:6px;">
          <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#5b21b6;">Your Rank</div>
          <div style="font-size:1rem; font-weight:800; color:#4c1d95;">${data.rank ? `#${data.rank} / ${data.totalParticipants}` : '--'}</div>
        </div>
        <div style="padding:8px; border:1px solid #bbf7d0; background:#f0fdf4; border-radius:6px;">
          <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#166534;">Correct</div>
          <div style="font-size:1rem; font-weight:800; color:#16a34a;">${data.correctAnswers}</div>
        </div>
        <div style="padding:8px; border:1px solid #fecaca; background:#fef2f2; border-radius:6px;">
          <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:#991b1b;">Incorrect / Not Attempted</div>
          <div style="font-size:1rem; font-weight:800; color:#dc2626;">${data.incorrectAnswers} / ${data.unanswered}</div>
        </div>
      </div>

      ${questionsHtml}
    </div>
  `;
}

function ensureAnswerKeyModal() {
  let modal = document.getElementById("sharedAnswerKeyModal");
  if (modal) return modal;

  modal = document.createElement("div");
  modal.className = "modal-backdrop";
  modal.id = "sharedAnswerKeyModal";
  modal.innerHTML = `
    <div class="modal-content" style="max-width: 820px; width: 94%; max-height: 88vh; display: flex; flex-direction: column;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; border-bottom:1px solid var(--border-color); padding-bottom:10px; margin-bottom:12px;">
        <h3 style="margin:0; color:var(--primary-navy); font-size:1.15rem;">📋 Examination Answer Key</h3>
        <button type="button" class="btn btn-outline btn-sm" onclick="hideModal('sharedAnswerKeyModal')">✕ Close</button>
      </div>
      <div id="sharedAnswerKeyModalBody" style="overflow-y:auto; padding-right:4px; flex:1;"></div>
    </div>
  `;
  modal.addEventListener("click", (e) => {
    if (e.target === modal) hideModal("sharedAnswerKeyModal");
  });
  document.body.appendChild(modal);
  return modal;
}

async function viewAnswerKey(examId, userId, submissionId = "", triggerBtn = null) {
  const originalText = triggerBtn ? triggerBtn.innerText : "";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.innerText = "Loading...";
  }

  try {
    const res = await apiCall("getSubmittedAnswerKey", { examId, userId, submissionId });
    if (!res.success) {
      showToast(res.error || "Unable to load answer key.", "danger", 5000);
      return;
    }

    ensureAnswerKeyModal();
    const bodyEl = document.getElementById("sharedAnswerKeyModalBody");
    if (bodyEl) {
      bodyEl.innerHTML = buildAnswerKeyHtml(res);
      bodyEl.scrollTop = 0;
    }
    showModal("sharedAnswerKeyModal");
  } catch (err) {
    console.error("Answer key view error:", err);
    showToast("Failed to load Answer Key: " + err.message, "danger", 5000);
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.innerText = originalText;
    }
  }
}

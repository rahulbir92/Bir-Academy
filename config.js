/**
 * BIR ACADEMY FOR COMPETITIVE EXAMINATION
 * Configuration File
 */

const CONFIG = {
  INSTITUTE_NAME: "Bir Academy for Competitive Examination",
  INSTITUTE_SHORT: "Bir Academy",
  TAGLINE: "Excellence in Competitive Examinations",

  // ============================================================
  // SUPABASE CLOUD DATABASE CONFIGURATION (RECOMMENDED FOR 50+ STUDENTS)
  // Get these from: Supabase Dashboard -> Project Settings (⚙️) -> API
  // ============================================================
  SUPABASE_URL: "https://xnlyjeofwqtvvsbfalgp.supabase.co",      // Paste your Project URL here: e.g. "https://abcdefghijklm.supabase.co"
  SUPABASE_ANON_KEY: "sb_publishable_aBcUdc4vaf4uNHQdU02rXA_rp0WkJqk", // Paste your 'anon' public key here: starts with "eyJhbGciOi..."

  // ============================================================
  // EMAIL OTP CONFIGURATION (100% FREE - NO CREDIT CARD NEEDED)
  // To send real verification emails to student inboxes:
  // Option 1: EmailJS (200 free emails/month, connects to your Gmail)
  // Option 2: Google Apps Script Web App (GOOGLE_SCRIPT_URL below)
  // If blank, simulated test OTP is displayed on screen for testing.
  // ============================================================
  EMAILJS_CONFIG: {
    serviceId: "service_yvk4g5b",    // EmailJS Service ID (e.g. "service_xxxxxxx")
    templateId: "template_tz0ywls",   // EmailJS Template ID (e.g. "template_xxxxxxx")
    publicKey: "WAfwR14Oc1TKXhmdd"     // EmailJS Public Key (e.g. "xxxxxxxxxxxxxxxx")
  },

  // Google Apps Script Web App URL (Optional backend for free email delivery)
  GOOGLE_SCRIPT_URL: "",

  // Storage Keys
  STORAGE_KEYS: {
    API_URL: "bir_academy_api_url",
    SUPABASE_URL: "bir_academy_supabase_url",
    SUPABASE_KEY: "bir_academy_supabase_key",
    TEACHER_AUTH: "bir_academy_teacher_token",
    STUDENT_AUTH: "bir_academy_student_token",
    CURRENT_STUDENT: "bir_academy_current_student",
    EXAMS: "bir_academy_exams",
    QUESTIONS: "bir_academy_questions",
    STUDENTS: "bir_academy_students",
    RESPONSES: "bir_academy_responses",
    FIREBASE_CONFIG: "bir_academy_firebase_config",
    EMAILJS_CONFIG: "bir_academy_emailjs_config",
    ACTIVE_EXAM_SESSION: "bir_academy_student_session"
  }
};

// Allow dynamically overriding Supabase & API URLs from teacher settings without modifying file
(function () {
  const savedEmailJs = localStorage.getItem(CONFIG.STORAGE_KEYS.EMAILJS_CONFIG);
  if (savedEmailJs) {
    try {
      const parsed = JSON.parse(savedEmailJs);
      if (parsed.publicKey) CONFIG.EMAILJS_CONFIG = parsed;
    } catch (e) { }
  }
  const savedSupabaseUrl = localStorage.getItem(CONFIG.STORAGE_KEYS.SUPABASE_URL);
  const savedSupabaseKey = localStorage.getItem(CONFIG.STORAGE_KEYS.SUPABASE_KEY);
  if (savedSupabaseUrl && savedSupabaseUrl.trim() !== "") {
    CONFIG.SUPABASE_URL = savedSupabaseUrl.trim();
  }
  if (savedSupabaseKey && savedSupabaseKey.trim() !== "") {
    CONFIG.SUPABASE_ANON_KEY = savedSupabaseKey.trim();
  }

  const savedUrl = localStorage.getItem(CONFIG.STORAGE_KEYS.API_URL);
  if (savedUrl && savedUrl.trim() !== "") {
    CONFIG.GOOGLE_SCRIPT_URL = savedUrl.trim();
  }
})();

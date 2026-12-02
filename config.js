// إعدادات الاتصال بـ Supabase — القيمتان عامّتان وآمن نشرهما.
// انسخهما من: Supabase ← Project Settings ← API
window.APP_CONFIG = {
  SUPABASE_URL: "",       // مثال: https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: "",  // المفتاح الذي اسمه anon public (وليس service_role)
  EMAIL_DOMAIN: "isteqamah-team.com" // يجب أن يطابق الدومين داخل ملف schema.sql
};

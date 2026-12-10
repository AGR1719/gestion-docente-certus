// Configuración del sistema.
// Sin SUPABASE_URL y SUPABASE_ANON_KEY la web no permite ingresar.
// Para conectarla,
// pega aquí tu "Project URL" y tu clave "publishable" (Settings > API Keys).
window.CERTUS_CONFIG = {
    SUPABASE_URL: "https://apaciinopllgczqzpold.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_tFaAFwEsHFIJOSi_26bPxA_uErmaz7n",
  DOMINIO: "certus.edu.pe",      // dominio institucional permitido
  BUCKET: "legajos",             // bucket de Supabase Storage
  MAX_MB: 5                      // tamaño máximo por documento
};

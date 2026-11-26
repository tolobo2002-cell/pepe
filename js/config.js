// Configuración del servidor. Si se deja vacío, la app funciona en "modo dispositivo" (sin cuenta).
export const CONFIG = {
  supabaseUrl: '',        // p. ej. https://abcd1234.supabase.co
  supabaseAnonKey: '',    // clave pública "anon" del proyecto de Supabase
  vapidPublicKey: '',     // clave pública para notificaciones push
  assistant: true,        // asistente de IA (necesita la función «assistant» en Supabase)
};

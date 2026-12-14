import { createClient } from "@supabase/supabase-js";

// La URL y la publishable key son públicas (viajan al navegador igualmente).
// Las variables de entorno permiten apuntar a otro proyecto sin tocar el código.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://undjaslgiwttvqoztkfz.supabase.co";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_m9s9-xNKFpw9kbNH9IsVww_ZYRJUJh6";

export const supabase = createClient(URL, KEY);

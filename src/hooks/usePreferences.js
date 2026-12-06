import { useEffect, useState } from "react";
import { supabase } from "../supabase";

export default function usePreferences(user) {
  const userId = user?.id;
  const [loaded, setLoaded] = useState(null);
  const [pending, setPending] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const preferences = loaded?.userId === userId ? loaded : null;
  const save = pending?.userId === userId ? pending : null;
  const darkMode = save?.darkMode ?? preferences?.data?.dark_mode ?? false;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();

    async function load() {
      const { data, error } = await supabase.from("user_preferences")
        .select("id,currency,dark_mode")
        .eq("user_id", userId)
        .abortSignal(controller.signal)
        .maybeSingle();
      if (!controller.signal.aborted) setLoaded({ userId, data, error });
    }

    load();
    return () => controller.abort();
  }, [userId]);

  async function changeDarkMode(nextMode) {
    if (!userId || !preferences || save) return;
    const operation = { userId, darkMode: nextMode };
    setPending(operation);
    setSaveError(null);

    try {
      let existing = preferences.data;
      if (preferences.error) {
        const { data, error } = await supabase.from("user_preferences")
          .select("id,currency,dark_mode").eq("user_id", userId).maybeSingle();
        if (error) throw error;
        existing = data;
        setLoaded((current) => current?.userId === userId ? { userId, data, error: null } : current);
      }
      const table = supabase.from("user_preferences");
      const query = existing
        ? table.update({ dark_mode: nextMode }).eq("id", existing.id).eq("user_id", userId)
        : table.insert({ user_id: userId, currency: "₹", dark_mode: nextMode });
      const { data, error } = await query.select("id,currency,dark_mode").single();
      if (error) throw error;
      setLoaded((current) => current?.userId === userId ? { userId, data, error: null } : current);
    } catch {
      setSaveError({ userId, message: "Couldn’t save your appearance. Please try again." });
    } finally {
      setPending((current) => current === operation ? null : current);
    }
  }

  return {
    darkMode,
    currency: preferences?.data?.currency || "₹",
    loading: !!userId && !preferences,
    saving: !!save,
    error: saveError?.userId === userId ? saveError?.message : null,
    changeDarkMode,
  };
}

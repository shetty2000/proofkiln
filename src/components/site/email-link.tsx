"use client";
import { useEffect } from "react";
import { api } from "@/lib/api";
import { useRouter } from "../progress";

/**
 * Finishes email links sent from the Supabase dashboard. They open the homepage with the details after
 * a "#", which only the browser can see, so they are passed to the server from here. None of them logs in.
 */
export function EmailLink() {
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(location.hash.slice(1));
    const accessToken = q.get("access_token");
    if (!accessToken && !q.has("error_code") && !q.has("error_description")) return;
    // Taken out of the address bar and the browser's history at once: it is as good as a password.
    history.replaceState(null, "", location.pathname + location.search);
    if (!accessToken) return router.replace("/login?error=link");
    if (!["recovery", "invite"].includes(q.get("type") ?? "")) return router.replace("/login?confirmed=1");
    api("POST", "/api/auth/link", { accessToken })
      .then(() => {
        router.replace("/new-password");
        router.refresh();
      })
      .catch(() => router.replace("/login?error=link"));
  }, [router]);
  return null;
}

// The website files the app shares (@web/…) mention the website's database
// client in one type. The app never uses it, so this stands in for it.
import type { SupabaseClient } from "@supabase/supabase-js";

export declare function createServiceClient(): SupabaseClient;

import Constants from 'expo-constants';
import { Ingredient, RecipeStep, Nutrition } from '../types/models';
import { supabase } from '../lib/supabase';

// A release build has no Metro dev server to derive a host from, so it MUST
// be given the real deployed backend URL via EXPO_PUBLIC_API_BASE_URL (set at
// build time — see .env.example). In local dev, with no override set, fall
// back to resolving the LAN IP Metro is already using
// (Constants.expoConfig.hostUri, e.g. "192.168.1.23:8081") so a phone running
// Expo Go/a dev client can still reach the backend on the same host, port 4000.
function resolveApiBase(): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) return process.env.EXPO_PUBLIC_API_BASE_URL;
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.23:8081" | undefined
  const host = hostUri?.split(':')[0];
  if (host) return `http://${host}:4000`;
  return 'http://localhost:4000';
}

export const API_BASE_URL = resolveApiBase();

async function post<T>(path: string, body: unknown): Promise<T> {
  // Every AI route requires a real signed-in session — the backend verifies
  // this token before doing anything (and rate-limits per user on top of it).
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // The backend answers errors as {"error": "<message written for the user>"}.
    // Show just that message — not the raw status line and JSON around it.
    let serverMessage: string | null = null;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.error === 'string' && parsed.error.trim()) serverMessage = parsed.error.trim();
    } catch {
      // Not JSON (e.g. an HTML gateway error page) — handled below.
    }
    if (res.status === 401) throw new Error('Sign in to use AI features.');
    if (res.status === 429) throw new Error(serverMessage ?? "You've hit the rate limit — try again shortly.");
    if (serverMessage) throw new Error(serverMessage);
    throw new Error(`Request to ${path} failed (${res.status}): ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export interface ExtractedRecipe {
  name: string;
  country: string;
  region: string;
  type: string;
  servings: number;
  timeMinutes: number;
  kcal: number;
  nutrition: Nutrition;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  sourceUrl?: string;
  // Only ever set for a URL import — the source post/page's own photo
  // (its og:image), not an AI-generated one. base64-encoded, raw (no
  // data: prefix yet) so the caller can pick the right data URI scheme
  // from photoMimeType.
  photoBase64?: string;
  photoMimeType?: string;
}

export function extractRecipe(input: { url?: string; text?: string; imageBase64?: string }): Promise<ExtractedRecipe> {
  return post<ExtractedRecipe>('/api/extract-recipe', input);
}

export interface ChatContext {
  recipeNames?: string[];
}

export interface ChatHistoryItem {
  role: 'user' | 'ai';
  text: string;
}

export function chatMessage(input: { message: string; history?: ChatHistoryItem[]; context?: ChatContext }): Promise<{ reply: string }> {
  return post<{ reply: string }>('/api/chat', input);
}

export function supportChat(input: { message: string; history?: ChatHistoryItem[] }): Promise<{ reply: string }> {
  return post<{ reply: string }>('/api/support-chat', input);
}

export function leftoverAlchemist(input: { imageBase64s?: string[]; text?: string; cuisine?: string }): Promise<ExtractedRecipe> {
  return post<ExtractedRecipe>('/api/leftover-alchemist', input);
}

// Unlike leftoverAlchemist, the returned ingredients' `have` field is
// actually populated here — true for what the user showed/listed, false for
// what the dish additionally needs. excludeNames lets a "Regenerate" button
// ask for something genuinely different from what's already been suggested.
export function whatCanIMake(input: { imageBase64s?: string[]; text?: string; cuisine?: string; excludeNames?: string[] }): Promise<ExtractedRecipe> {
  return post<ExtractedRecipe>('/api/what-can-i-make', input);
}

export function estimateNutrition(input: { ingredients: Ingredient[]; servings: number }): Promise<{ kcal: number; nutrition: Nutrition }> {
  return post<{ kcal: number; nutrition: Nutrition }>('/api/estimate-nutrition', input);
}

export interface ScannedIngredient {
  name: string;
  alternateNames: string[];
  englishOrScientificName: string;
  description: string;
  commonUses: string[];
  substitutes: string[];
}

export function scanIngredient(input: { imageBase64: string }): Promise<ScannedIngredient> {
  return post<ScannedIngredient>('/api/scan-ingredient', input);
}

export interface PartyCourse {
  course: 'Main' | 'Side' | 'Dessert' | 'Drinks';
  dishName: string;
  description: string;
  servesNote: string;
}

export interface PartyTimelineItem {
  label: string;
  hoursBeforeGuests: number;
  note: string;
}

export interface PartyPlan {
  theme: string;
  courses: PartyCourse[];
  timeline: PartyTimelineItem[];
  estimatedBudget: number;
  shoppingList: Ingredient[];
}

// Not called anywhere in the app — Party Planner now builds its spread from
// the user's own recipes (PartyPlannerScreen) instead of generating one with
// AI. Kept in sync with the still-present /api/party-plan backend route
// (server/routes/partyPlan.js) pending a decision on removing both.
export function generatePartyPlan(input: {
  guestCount: number;
  occasion: string;
  budgetTotal?: number;
  dietary?: string[];
  cuisine?: string;
}): Promise<PartyPlan> {
  return post<PartyPlan>('/api/party-plan', input);
}

export function getRecipeStory(input: { name: string; country: string; region?: string; type: string }): Promise<{ story: string }> {
  return post<{ story: string }>('/api/recipe-story', input);
}

export interface IngredientSubstitute {
  name: string;
  note: string;
}

export function getIngredientSubstitute(input: { name: string; recipeName?: string; context?: string }): Promise<{ substitutes: IngredientSubstitute[] }> {
  return post<{ substitutes: IngredientSubstitute[] }>('/api/substitute-ingredient', input);
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Permanently deletes the signed-in account and everything owned by it
 * (recipes, meal plan, grocery list, kitchen membership) — every table
 * cascades off the auth user server-side. Irreversible. */
export async function deleteAccount(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in required');
  const res = await fetch(`${API_BASE_URL}/api/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text ? JSON.parse(text).error : `Could not delete account (${res.status})`);
  }
}

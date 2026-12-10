import "server-only";
import { GoogleGenAI } from "@google/genai";
import { serverEnv } from "@/core/env";

let instance: GoogleGenAI | null = null;

/** Cliente único de Gemini. Solo servidor: la API key nunca llega al navegador (constitución III). */
export function getGenAI(): GoogleGenAI {
  instance ??= new GoogleGenAI({ apiKey: serverEnv().GEMINI_API_KEY });
  return instance;
}

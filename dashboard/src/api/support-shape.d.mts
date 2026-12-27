import type { SupportMessage, SupportThread } from "./types";

export function normalizeSupportMessage(raw: unknown): SupportMessage;
export function normalizeSupportThread(raw: unknown): SupportThread;
export function normalizeSupportThreads(raw: unknown): { count: number; threads: SupportThread[] };
export function normalizeSupportThreadPage(raw: unknown): { count: number; messages: SupportMessage[] };

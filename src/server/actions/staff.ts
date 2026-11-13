'use server';
import { revalidatePath } from 'next/cache';
import { door, showable, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { staff } from '@/server/session';

// Every staff action goes through the door: the database checks the person, the second factor and the role, writes
// the audit log and applies the rule. This file only passes the form along and shows the answer in plain words.
export interface ActionState { ok: boolean; message: string }
async function act<C extends DoorCall>(call: C, name: DoorNames[C], p: Record<string, unknown>, done: string, paths: string[]): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await door(s, call, name, p); } catch (e) { return { ok: false, message: showable(e) }; }
  for (const path of paths) revalidatePath(path);
  return { ok: true, message: done };
}
const id = (f: FormData) => String(f.get('id') ?? '');

export async function claimLead(_: ActionState, f: FormData) { return act('staff_do', 'lead_claim', { id: id(f) }, 'This lead is yours.', ['/staff/leads', `/staff/leads/${id(f)}`]); }
export async function setLeadStatus(_: ActionState, f: FormData) { return act('staff_do', 'lead_status', { id: id(f), status: String(f.get('status') ?? ''), next_step: String(f.get('next_step') ?? '') }, 'Status saved.', ['/staff/leads', `/staff/leads/${id(f)}`, '/staff/todos']); }
export async function addLeadNote(_: ActionState, f: FormData) { return act('staff_do', 'lead_note', { id: id(f), body: String(f.get('body') ?? '') }, 'Note saved.', [`/staff/leads/${id(f)}`]); }
export async function closeTodo(_: ActionState, f: FormData) { return act('staff_do', 'todo_close', { id: id(f) }, 'Done.', ['/staff', '/staff/todos']); }
export async function snoozeTodo(_: ActionState, f: FormData) { return act('staff_do', 'todo_snooze', { id: id(f), until: new Date(Date.now() + 24 * 3600_000).toISOString() }, 'Waiting until tomorrow.', ['/staff', '/staff/todos']); }
export async function readAlerts(_: ActionState, f: FormData) { return act('staff_do', 'alert_read', id(f) ? { id: id(f) } : {}, 'Marked as read.', ['/staff/alerts']); }
export async function reportBug(_: ActionState, f: FormData) { return act('staff_do', 'bug_report', { body: String(f.get('body') ?? ''), path: String(f.get('path') ?? '/staff') }, 'Thanks. The report is with the team.', []); }
export async function saveSetting(_: ActionState, f: FormData) {
  const raw = String(f.get('value') ?? '');
  let value: unknown = raw;
  if (raw === 'true' || raw === 'false') value = raw === 'true';
  else if (/^-?\d+(\.\d+)?$/.test(raw)) value = Number(raw);
  else if (raw === '' && f.get('nullable') === '1') value = null;
  return act('admin_do', 'setting_set', { key: String(f.get('key') ?? ''), value }, 'Setting saved.', ['/admin/settings']);
}
export async function approveLegal(_: ActionState, f: FormData) { return act('admin_do', 'legal_approve', { slug: String(f.get('slug') ?? ''), version: Number(f.get('version') ?? 0) }, 'Approved.', ['/admin/settings']); }
export async function useGameCode(_: ActionState, f: FormData) { return act('staff_do', 'game_code_use', { code: String(f.get('code') ?? '') }, 'Code marked as used.', ['/staff/games']); }
export async function saveGamePrize(_: ActionState, f: FormData) {
  return act('admin_do', 'game_prize_save', { key: String(f.get('key') ?? ''), label: String(f.get('label') ?? ''), weight: Number(f.get('weight') ?? 0), active: f.get('active') === 'true' }, 'Prize saved.', ['/staff/games']);
}

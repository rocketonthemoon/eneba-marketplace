// Rules for the My Details form (US-6.2, api-contracts.md "Account").
// Pure functions, kept apart from the page so they are easy to test.

import type { User } from '@/shared/session/session';

export interface ProfileForm {
  fullName: string;
  username: string;
}

/** The `PATCH /api/account` body: only the fields the buyer changed. */
export type ProfilePatch = Partial<ProfileForm>;

export type ProfileErrors = Partial<Record<keyof ProfileForm | 'form', string>>;

const FIELD_MESSAGES: Record<keyof ProfileForm, string> = {
  fullName: 'Enter a name of 1–100 characters, without < >, line breaks or hidden characters.',
  username: 'Use 3–30 lowercase letters, digits or underscores.',
};

const SAVE_FAILED = "Couldn't save your details. Please try again.";

export function formFromUser(user: User): ProfileForm {
  return { fullName: user.fullName ?? '', username: user.username ?? '' };
}

/** Usernames are lowercase only, so the field lowercases as the buyer types. */
export function usernameInput(raw: string): string {
  return raw.toLowerCase();
}

/**
 * What to send. The server trims the full name, so spaces alone are no change.
 * A cleared value is still sent: the server refuses it with a field error
 * (a field can't be cleared), which the form then shows.
 */
export function changedFields(user: User, form: ProfileForm): ProfilePatch {
  const patch: ProfilePatch = {};
  if (form.fullName.trim() !== (user.fullName ?? '')) patch.fullName = form.fullName;
  if (form.username !== (user.username ?? '')) patch.username = form.username;
  return patch;
}

interface CodedError {
  code: string;
  details?: unknown;
}

function isCoded(err: unknown): err is CodedError {
  return typeof err === 'object' && err !== null && typeof (err as { code?: unknown }).code === 'string';
}

function isFormField(name: unknown): name is keyof ProfileForm {
  return name === 'fullName' || name === 'username';
}

/** Turns a failed save into messages: inline per field, or one for the form. */
export function saveErrors(err: unknown): ProfileErrors {
  if (!isCoded(err)) return { form: SAVE_FAILED };
  if (err.code === 'USERNAME_TAKEN') return { username: 'Username already taken' };
  if (err.code === 'VALIDATION_FAILED') {
    const list = (err.details as { fields?: unknown } | null | undefined)?.fields;
    const out: ProfileErrors = {};
    if (Array.isArray(list)) {
      for (const item of list) {
        const field = (item as { field?: unknown } | null)?.field;
        if (isFormField(field)) out[field] = FIELD_MESSAGES[field];
      }
    }
    if (Object.keys(out).length > 0) return out;
  }
  return { form: SAVE_FAILED };
}

const JOINED = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "5 March 2026", or null for a date that can't be read. */
export function joinedOn(createdAt: string): string | null {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? null : JOINED.format(date);
}

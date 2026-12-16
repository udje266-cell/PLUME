import { describe, expect, it } from 'vitest';
import { NOTIF_PROMPT_SNOOZE_MS, notifPromptMode, parseNotifPromptRecord, type NotifPromptEnv } from './notifPrompt';

const base: NotifPromptEnv = {
  native: false, ios: false, standalone: false, pushSupported: true, permission: 'default', record: null, now: 1_000_000_000_000,
};

describe('notifPromptMode', () => {
  it('asks a web visitor who never answered, existing account or not', () => {
    expect(notifPromptMode(base)).toBe('ask');
  });

  it('never asks in the native app or once the browser has decided', () => {
    expect(notifPromptMode({ ...base, native: true })).toBe('none');
    expect(notifPromptMode({ ...base, permission: 'granted' })).toBe('none');
    expect(notifPromptMode({ ...base, permission: 'denied' })).toBe('none');
  });

  it('does not ask again after an answer, and waits 14 days after « later »', () => {
    expect(notifPromptMode({ ...base, record: { answer: 'enabled', at: base.now } })).toBe('none');
    expect(notifPromptMode({ ...base, record: { answer: 'blocked', at: base.now } })).toBe('none');
    expect(notifPromptMode({ ...base, record: { answer: 'later', at: base.now - 1000 } })).toBe('none');
    expect(notifPromptMode({ ...base, record: { answer: 'later', at: base.now - NOTIF_PROMPT_SNOOZE_MS - 1 } })).toBe('ask');
  });

  it('explains the home screen step on iPhone outside the installed app', () => {
    expect(notifPromptMode({ ...base, ios: true, pushSupported: false, permission: 'unsupported' })).toBe('ios-install');
    expect(notifPromptMode({ ...base, ios: true, standalone: true })).toBe('ask');
  });

  it('stays hidden where the browser cannot receive push', () => {
    expect(notifPromptMode({ ...base, pushSupported: false })).toBe('none');
  });
});

describe('parseNotifPromptRecord', () => {
  it('reads a valid record and ignores anything else', () => {
    expect(parseNotifPromptRecord('{"answer":"later","at":5}')).toEqual({ answer: 'later', at: 5 });
    expect(parseNotifPromptRecord('{"answer":"oops","at":5}')).toBeNull();
    expect(parseNotifPromptRecord('pas du json')).toBeNull();
    expect(parseNotifPromptRecord(null)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { emailProblem, nameProblem, passwordProblem, signupProblem } from './signup';

describe('sign-up checks', () => {
  it('accepts a normal email and rejects bad or throwaway ones', () => {
    expect(emailProblem('jo@gmail.com')).toBeNull();
    expect(emailProblem(' Jo@Naver.com ')).toBeNull();
    expect(emailProblem('jo@')).toMatch(/look right/);
    expect(emailProblem('jo@mailinator.com')).toMatch(/real email/);
    expect(emailProblem('jo@x.yopmail.com')).toMatch(/real email/);
  });
  it('needs 8+ characters with a letter and a number', () => {
    expect(passwordProblem('short1')).toMatch(/8 characters/);
    expect(passwordProblem('abcdefgh')).toMatch(/letter and one number/);
    expect(passwordProblem('12345678')).toMatch(/letter and one number/);
    expect(passwordProblem('sunny4walk')).toBeNull();
    expect(passwordProblem('jongeun99x', 'jongeun@gmail.com')).toMatch(/email/);
    expect(passwordProblem('Password1')).toMatch(/easy/);
  });
  it('needs a name and the agreement', () => {
    expect(nameProblem('  ')).toMatch(/name/);
    expect(signupProblem('Jo', 'jo@gmail.com', 'sunny4walk', false)).toMatch(/agree/);
    expect(signupProblem('Jo', 'jo@gmail.com', 'sunny4walk', true)).toBeNull();
  });
});

import { emailSuggestion, mailVerdict } from './signup';

describe('email typos and real domains', () => {
  it('suggests a fix for common typos', () => {
    expect(emailSuggestion('jo@gmial.com')).toBe('jo@gmail.com');
    expect(emailSuggestion('jo@gmail.co')).toBe('jo@gmail.com');
    expect(emailSuggestion('jo@navr.com')).toBe('jo@naver.com');
    expect(emailSuggestion('jo@hanmial.net')).toBe('jo@hanmail.net');
    expect(emailSuggestion('jo@gmail.com')).toBeNull();
    expect(emailSuggestion('jo@korea.ac.kr')).toBeNull();
    expect(emailSuggestion('jo@')).toBeNull();
  });
  it('refuses domains that cannot get mail', () => {
    expect(mailVerdict({ Status: 3 })).toBe('no');
    expect(mailVerdict({ Status: 0, Answer: [{ type: 15, data: '0 .' }] })).toBe('no');
    expect(mailVerdict({ Status: 0, Answer: [{ type: 15, data: '5 gmail-smtp-in.l.google.com.' }] })).toBe('yes');
    expect(mailVerdict({ Status: 0 }, { Status: 0 })).toBe('no');
    expect(mailVerdict({ Status: 0 }, { Status: 0, Answer: [{ type: 1, data: '1.2.3.4' }] })).toBe('yes');
    expect(mailVerdict({ Status: 2 })).toBe('unknown');
    expect(mailVerdict({ Status: 0 })).toBe('unknown');
  });
});

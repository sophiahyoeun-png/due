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

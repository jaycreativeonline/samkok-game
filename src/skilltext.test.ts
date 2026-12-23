import { describe, expect, it } from 'vitest';
import { GENERALS } from '../shared/engine';
import { skillLines, skillPlain } from './skilltext';

describe('skill text lines', () => {
  it('leaves a one-line skill as plain text', () => {
    expect(skillLines('จั่วการ์ด 1 ใบ')).toBe('จั่วการ์ด 1 ใบ');
  });
  it('gives each use its own line, named or numbered', () => {
    const html = skillLines('ใช้กระบี่:\n[1 อัน] ก\n[2 อัน] ข');
    expect(html.match(/class="skl"/g)).toHaveLength(2);
    expect(html).toContain('1 อัน</b><span>ก');
    expect(skillLines('ก\nข')).toContain('2.</b><span>ข');
  });
  it('starts counting again under each heading', () => {
    expect(skillLines('เริ่ม\n# A\nก\nข\n# B\nค').match(/>1\.</g)).toHaveLength(2);
  });
  it('leaves no markup in any tooltip, and no old separators in any skill', () => {
    for (const g of Object.values(GENERALS))
      for (const s of g.skills) {
        expect(skillPlain(s.text)).not.toMatch(/\n|^\[|· \[|# /);
        expect(s.text).not.toContain(' · ');
      }
  });
});

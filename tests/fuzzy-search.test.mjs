import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fuzzySearch, normalizeText } from '../assets/fuzzy-search.js';

// Mock dataset — intentionally decoupled from real portfolio items
const MOCK_COMMANDS = [
  { id: 'home', label: 'Home Overview', meta: 'Section', keywords: 'top start intro' },
  { id: 'about', label: 'About Me', meta: 'Section', keywords: 'bio profile' },
  { id: 'about-team', label: 'About Our Engineering Team', meta: 'Section', keywords: 'people culture' },
  { id: 'experience', label: 'Experience & Education', meta: 'Section', keywords: 'work career school' },
  { id: 'projects', label: 'Projects Showcase', meta: 'Section', keywords: 'work portfolio apps' },
  { id: 'projects-archive', label: 'Project Archive Notes', meta: 'Archive', keywords: 'old experiments' },
  { id: 'stack', label: 'Tech Stack', meta: 'Section', keywords: 'skills tools languages' },
  { id: 'blog', label: 'Open Tech Blog', meta: '/blogs/', keywords: 'articles writing notes' },
  { id: 'theme', label: 'Toggle Dark / Light Theme', meta: 'Action', keywords: 'mode appearance color' },
  { id: 'email', label: 'Copy Email Address', meta: 'Clipboard', keywords: 'mail contact gmail' },
  { id: 'github', label: 'Visit GitHub Profile', meta: 'External', keywords: 'code repos' },
  { id: 'linkedin', label: 'Visit LinkedIn Profile', meta: 'External', keywords: 'social network' },
  { id: 'vi', label: 'Đọc Bài Viết Tiếng Việt', meta: 'Blog', keywords: 'tieng viet' },
];

function ids(query) {
  return fuzzySearch(MOCK_COMMANDS, query).map((r) => r.item.id);
}

describe('normalizeText', () => {
  it('lowercases, trims, collapses spaces, and strips Vietnamese diacritics', () => {
    assert.equal(normalizeText('  Đọc   Bài Viết  '), 'doc bai viet');
    assert.equal(normalizeText('  ABOUT   ME '), 'about me');
  });
});

describe('fuzzySearch — empty & whitespace queries', () => {
  it('returns all items in original order for empty query', () => {
    assert.deepEqual(ids(''), MOCK_COMMANDS.map((c) => c.id));
  });

  it('returns all items in original order for whitespace-only query', () => {
    assert.deepEqual(ids('   '), MOCK_COMMANDS.map((c) => c.id));
  });
});

describe('fuzzySearch — exact, prefix & runner-up ranking', () => {
  it('ranks exact match #1 and keeps partial substring runner-up below it', () => {
    const res = ids('about me');
    assert.equal(res[0], 'about');
    assert.ok(res.includes('about-team') ? res.indexOf('about') < res.indexOf('about-team') : true);
  });

  it('ranks shorter label higher on shared prefix', () => {
    const res = ids('about');
    assert.deepEqual(res.slice(0, 2), ['about', 'about-team']);
  });

  it('ranks primary label match above secondary meta/keyword matches', () => {
    const res = ids('tech');
    assert.deepEqual(res.slice(0, 2), ['stack', 'blog']);
  });

  it('orders multi-item results for "project" from closest to broader', () => {
    const res = ids('project');
    assert.deepEqual(res, ['projects', 'projects-archive']);
  });

  it('ranks direct label matches ahead of meta-only "section" matches', () => {
    const res = ids('section');
    assert.ok(res.length >= 6);
    assert.equal(res[0], 'home');
    assert.ok(res.includes('about'));
    assert.ok(res.includes('stack'));
  });
});

describe('fuzzySearch — subsequence & typo tolerance', () => {
  it('matches "Aou" -> "About Me" as top 1 and keeps "About Our Engineering Team" as runner-up', () => {
    const res = ids('Aou');
    assert.equal(res[0], 'about');
    assert.equal(res[1], 'about-team');
  });

  it('matches single-transposition typo "abotu" -> About Me first', () => {
    const res = ids('abotu');
    assert.equal(res[0], 'about');
    assert.ok(res.includes('about-team'));
  });

  it('matches missing-char typo "githb" -> Visit GitHub Profile', () => {
    assert.equal(ids('githb')[0], 'github');
  });

  it('matches typo "linledin" -> Visit LinkedIn Profile', () => {
    assert.equal(ids('linledin')[0], 'linkedin');
  });

  it('matches missing-char typo "thme" -> Toggle Dark / Light Theme', () => {
    assert.equal(ids('thme')[0], 'theme');
  });

  it('matches consonant subsequence "prj" -> Projects Showcase then Project Archive Notes', () => {
    const res = ids('prj');
    assert.equal(res[0], 'projects');
    assert.equal(res[1], 'projects-archive');
  });
});

describe('fuzzySearch — acronyms & multi-token queries', () => {
  it('matches acronym "am" -> About Me', () => {
    assert.equal(ids('am')[0], 'about');
  });

  it('matches acronym "ee" -> Experience & Education', () => {
    assert.equal(ids('ee')[0], 'experience');
  });

  it('matches multi-word out-of-order query "email copy"', () => {
    assert.equal(ids('email copy')[0], 'email');
  });

  it('matches multi-word cross-field query "github external"', () => {
    const res = ids('github external');
    assert.equal(res[0], 'github');
    assert.equal(res.length, 1);
  });

  it('matches "profile" with both GitHub and LinkedIn ranked above keyword-only About Me', () => {
    const res = ids('profile');
    assert.deepEqual(res.slice(0, 2), ['github', 'linkedin']);
    assert.equal(res[2], 'about');
  });

  it('matches Vietnamese text without diacritics', () => {
    assert.equal(ids('doc bai')[0], 'vi');
    assert.equal(ids('tieng viet')[0], 'vi');
  });
});

describe('fuzzySearch — not found & punctuation safety', () => {
  it('returns empty array for ">" (punctuation-only non-existent query)', () => {
    assert.deepEqual(ids('>'), []);
  });

  it('returns empty array for "???"', () => {
    assert.deepEqual(ids('???'), []);
  });

  it('returns empty array for nonsense query "zzzzqqqq"', () => {
    assert.deepEqual(ids('zzzzqqqq'), []);
  });

  it('does not match when any token in a multi-token query misses', () => {
    assert.deepEqual(ids('about zzzzqqqq'), []);
  });

  it('still matches literal slash in "/blogs/"', () => {
    assert.equal(ids('/blogs/')[0], 'blog');
  });
});

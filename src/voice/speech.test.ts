import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NEURAL_VOICES,
  extractCompleteSentences,
  formatForSpeech,
  getVoiceTuning,
  pickVoice,
} from './speech.ts';

test('formatForSpeech expands biochemistry shorthand and strips PMID citations', () => {
  const input = '**Ser203** sits inside the 20 Å gorge, and **HOH931** bridges E20 at 3.06 Å [PMID:23035744]. AChE shows **515×** selectivity!';
  const out = formatForSpeech(input);
  assert.equal(out.includes('PMID'), false);
  assert.equal(out.includes('**'), false);
  assert.match(out, /Serine 203/);
  assert.match(out, /20 angstroms/);
  assert.match(out, /water 931/);
  assert.match(out, /3\.06 angstroms/);
  assert.match(out, /acetylcholinesterase/);
  assert.match(out, /515 times/);
});

test('extractCompleteSentences streams sentences without splitting decimals', () => {
  const res = extractCompleteSentences('This is cool! This bond is 2.94 Å long. Let us zoom into');
  assert.deepEqual(res.ready, ['This is cool!', 'This bond is 2.94 Å long.']);
  assert.equal(res.remainder, 'Let us zoom into');
});

test('extractCompleteSentences ignores common abbreviations', () => {
  const res = extractCompleteSentences('It blocks ACh, e.g. in the brain. Pretty neat?');
  assert.deepEqual(res.ready, ['It blocks ACh, e.g. in the brain.']);
  assert.equal(res.remainder, 'Pretty neat?');
});

test('pickVoice prefers Enhanced/Natural voices and avoids robotic baritone voices', () => {
  const fakeVoices = [
    { name: 'Alex', lang: 'en-US' },
    { name: 'Fred', lang: 'en-US' },
    { name: 'Daniel', lang: 'en-GB' },
    { name: 'Daniel (Enhanced)', lang: 'en-GB' },
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Ava (Enhanced)', lang: 'en-US' },
  ] as unknown as SpeechSynthesisVoice[];

  assert.equal(pickVoice('male', fakeVoices)?.name, 'Daniel (Enhanced)');
  assert.equal(pickVoice('female', fakeVoices)?.name, 'Ava (Enhanced)');
});

test('getVoiceTuning keeps natural un-warped pitch === 1.0', () => {
  assert.equal(getVoiceTuning('female').pitch, 1.0);
  assert.equal(getVoiceTuning('male').pitch, 1.0);
  assert.ok(getVoiceTuning('female').rate >= 1.0 && getVoiceTuning('female').rate <= 1.08);
  assert.ok(getVoiceTuning('male').rate >= 1.0 && getVoiceTuning('male').rate <= 1.08);
});

test('NEURAL_VOICES provides warm female and bright male presets', () => {
  assert.ok(NEURAL_VOICES.some((v) => v.gender === 'female'));
  assert.ok(NEURAL_VOICES.some((v) => v.gender === 'male'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { radioTurn, requests, station } from './radio-contact';
const caller = 'DL/JA1ABC/P';
test('the local station keeps its facts, asks reciprocal questions and honors AGN', () => {
  for (const topic of requests) {
    const first = radioTurn(` ${topic.toLowerCase()} ? k `, caller, {})!;
    assert.equal(first.detail?.value, station(caller)[topic]);
    assert.ok(first.incoming.includes(`UR ${topic}?`));
    const second = radioTurn(topic, caller, { [topic]: 'SENT' })!;
    assert.deepEqual(second.detail, first.detail);
    assert.ok(!second.incoming.includes('UR '));
    const repeat = radioTurn('AGN', caller, {}, first)!;
    assert.equal(repeat.incoming, first.incoming);
    assert.equal(repeat.outgoing, 'AGN K');
  }
});
test('only supported exchanges generate audio and a sign-off uses the name given in this contact', () => {
  for (const line of [
    '',
    'AGN',
    'NAME 123',
    'QTH invalid!',
    'WX ? TEST',
    'PWR 100',
    'NAME UNBOUNDEDVALUE',
  ])
    assert.equal(radioTurn(line, caller, {}), null);
  assert.deepEqual(radioTurn('my name is Jo k', caller, {})?.given, { topic: 'NAME', value: 'JO' });
  assert.equal(radioTurn('73', caller, { NAME: 'JO' })?.incoming, `73 JO DE ${caller}`);
  assert.equal(radioTurn('73', caller, {})?.incoming, `73 DE ${caller}`);
});

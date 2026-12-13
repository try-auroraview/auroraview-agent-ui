import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement as h} from 'react';
import {renderToStaticMarkup as html} from 'react-dom/server';
import {AgentComposerFooter, AgentProjectPicker, AgentVoiceButton} from '../dist/composer-controls.js';

const labels={choose:'Choose project',change:'Change project',clear:'Remove project'};
test('empty and active project reflect native capabilities without disclosing a path',()=>{
  const empty=html(h(AgentProjectPicker,{labels,onChoose:()=>{}}));
  assert.match(empty,/Choose project/);
  assert.doesNotMatch(empty,/Remove project|type="file"/);
  const chosen=html(h(AgentProjectPicker,{labels,selectedName:'Workshop <4>',onChoose:()=>{},onClear:()=>{}}));
  assert.match(chosen,/Workshop &lt;4&gt;/);
  assert.match(chosen,/Change project/);
  assert.match(chosen,/Remove project/);
});
test('voice never submits a form or starts on mount, and finalization disables it',()=>{
  for (const state of ['idle','starting','listening','stopping']) {
    const button=h(AgentVoiceButton,{state,label:'Dictate',onClick:()=>assert.fail('gesture only')});
    const output=html(h(AgentComposerFooter,{controls:button},'Send'));
    assert.match(output,/type="button"/);
    assert.match(output,/av-agent-composer-actions/);
    assert.match(output,/data-voice-primary="true"/);
    assert.equal(output.includes('aria-pressed="true"'),state!=='idle');
    assert.equal(output.includes('disabled=""'),state==='stopping');
  }
});

test('native and reading layouts can reuse the same two controlled slots',()=>{
  const classes={root:'frame-bottom',controls:'frame-tools',actions:'frame-actions'};
  const output=html(h(AgentComposerFooter,{classes,controls:'Select'},'Stop'));
  assert.match(output,/class="frame-tools">Select<\/div><div class="frame-actions">Stop/);
  assert.match(output,/class="frame-bottom" data-dcc-slot="toolbar"/);
});

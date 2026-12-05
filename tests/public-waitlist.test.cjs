const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require('node:path').join(__dirname, '../public-waitlist.js'), 'utf8');
const fallback = 'We could not save your request. Please try again.';
async function fixture(fetch) {
 let submit;
 const nodes = {
  waitlistForm: {elements: {fullName: {value: 'Test User'}, email: {value: 'test@example.com'}, consent: {checked: true}}, dataset: {}, reportValidity: () => true, addEventListener: (_, fn) => {submit = fn;}},
  submitBtn: {disabled: false}, message: {}, formView: {hidden: false, style: {}},
  successView: {hidden: true, style: {}, setAttribute() {}, focus() {this.focused = true;}}
 };
 vm.runInNewContext(source, {document: {getElementById: id => nodes[id]}, fetch, AbortController, setTimeout, clearTimeout});
 await submit({preventDefault() {}});
 assert.equal(nodes.submitBtn.disabled, false);
 return nodes;
}
for (const [label, response] of [
 ['non-JSON gateway response', {ok: false, json: async () => {throw new SyntaxError('Unexpected token <');}}],
 ['null JSON response', {ok: true, json: async () => null}],
 ['non-string error', {ok: false, json: async () => ({error: {code: 'bad'}})}],
 ['rejected success flag', {ok: true, json: async () => ({accepted: false})}]
]) test(label, async () => {
 const nodes = await fixture(async () => response);
 assert.equal(nodes.message.textContent, fallback);
 assert.equal(nodes.formView.hidden, false);
 assert.equal(nodes.successView.hidden, true);
});
test('explicit server rejection is preserved', async () => {
 const nodes = await fixture(async () => ({ok: false, json: async () => ({error: 'Please retry later.'})}));
 assert.equal(nodes.message.textContent, 'Please retry later.');
 assert.equal(nodes.successView.hidden, true);
});
test('accepted response shows confirmation and focuses it', async () => {
 const nodes = await fixture(async () => ({ok: true, json: async () => ({accepted: true})}));
 assert.equal(nodes.formView.hidden, true);
 assert.equal(nodes.successView.hidden, false);
 assert.equal(nodes.successView.focused, true);
});
test('aborted request remains a timeout', async () => {
 const nodes = await fixture(async () => {throw Object.assign(new Error('aborted'), {name: 'AbortError'});});
 assert.equal(nodes.message.textContent, 'The request took too long. Please try again.');
});
test('aborted response body remains a timeout', async () => {
 const nodes = await fixture(async () => ({ok: true, json: async () => {throw Object.assign(new Error('aborted'), {name: 'AbortError'});}}));
 assert.equal(nodes.message.textContent, 'The request took too long. Please try again.');
});

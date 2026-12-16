import { unsafe } from '@knno/jsx';
const userInput = '<script>';
const ok = unsafe('<b>static</b>');
const bad = unsafe(userInput);
const badTmpl = unsafe(`<b>${userInput}</b>`);
const okTmpl = unsafe(`<b>static</b>`);
function C() { return <div>{unsafe(userInput)}</div>; }

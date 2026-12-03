import './styles.css';

import { invoke } from '@tauri-apps/api/core';

import { charFromKey, createSession, press } from './typing';
import { WORDS } from './words';

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`#${id} is missing in index.html`);
  }
  return element;
}

const doneElement = getElement('done');
const cursorElement = getElement('cursor');
const aheadElement = getElement('ahead');

let session = createSession(WORDS);

function render(): void {
  doneElement.textContent = session.done;
  cursorElement.textContent = session.ahead.charAt(0);
  cursorElement.classList.toggle('missed', session.missed);
  aheadElement.textContent = session.ahead.slice(1);
}

function hideWindow(): void {
  invoke('hide_window').catch((error: unknown) => {
    console.error(error);
  });
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  // 長押しの連続入力を受けると、同じ文字が続く箇所を勝手に通り過ぎ、その先でミスの表示が点滅する
  if (event.repeat) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    hideWindow();
    return;
  }

  const char = charFromKey(event.key, event.code);
  if (char === undefined) return;
  event.preventDefault();
  session = press(session, char, WORDS);
  render();
});

window.addEventListener('blur', () => {
  session = createSession(WORDS);
  render();
});

render();

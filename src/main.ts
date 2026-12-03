import './styles.css';

import { invoke } from '@tauri-apps/api/core';

function hideWindow(): void {
  invoke('hide_window').catch((error: unknown) => {
    console.error(error);
  });
}

window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  hideWindow();
});

function missing(target: string): Error {
  return new Error(`${target} is missing or has an unexpected type in settings.html`);
}

export function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) throw missing(`#${id}`);
  return element;
}

export function getButton(id: string): HTMLButtonElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLButtonElement)) throw missing(`#${id}`);
  return element;
}

export function getDialog(id: string): HTMLDialogElement {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLDialogElement)) throw missing(`#${id}`);
  return element;
}

export function getTypingRoot(container: HTMLElement): HTMLElement {
  const element = container.querySelector('.typing');
  if (!(element instanceof HTMLElement)) throw missing('.typing');
  return element;
}

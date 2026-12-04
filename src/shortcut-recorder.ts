import { formatModifiers, shortcutFromKey } from './settings-model';

type Handlers = {
  // 記録が始まった
  onStart: () => void;
  // キーの組み合わせが決まらないまま、記録が終わった
  onCancel: () => void;
  // キーの組み合わせが決まった
  onRecord: (shortcut: string) => void;
  // 記録中かどうか、または押している修飾キーが変わった
  onChange: () => void;
};

export type ShortcutRecorder = {
  isRecording: () => boolean;
  // 記録中に押している修飾キーの記号。押していなければ空
  heldModifiers: () => string;
};

// ボタンを押すと記録が始まり、次に押したキーの組み合わせを受け取る
export function createShortcutRecorder(button: HTMLButtonElement, handlers: Handlers): ShortcutRecorder {
  let isRecording = false;
  let heldModifiers = '';
  // 記録を終えたキーがSpaceのとき、キーを離した時点でボタンが押された扱いになり、記録がもう一度始まる
  let shouldIgnoreSpaceKeyup = false;

  const start = (): void => {
    isRecording = true;
    heldModifiers = '';
    // WebKitは、クリックしてもボタンにフォーカスを移さない。移さないと、このボタンにキーが届かない
    button.focus();
    handlers.onStart();
    handlers.onChange();
  };

  const cancel = (): void => {
    if (!isRecording) return;
    isRecording = false;
    handlers.onCancel();
    handlers.onChange();
  };

  button.addEventListener('click', () => {
    if (isRecording) {
      cancel();
    } else {
      start();
    }
  });

  button.addEventListener('keydown', (event) => {
    if (!isRecording) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      cancel();
      return;
    }
    const shortcut = shortcutFromKey(event);
    if (shortcut === undefined) {
      heldModifiers = formatModifiers(event);
      handlers.onChange();
      return;
    }
    shouldIgnoreSpaceKeyup = event.code === 'Space';
    isRecording = false;
    handlers.onRecord(shortcut);
  });

  button.addEventListener('keyup', (event) => {
    if (event.code === 'Space' && shouldIgnoreSpaceKeyup) {
      shouldIgnoreSpaceKeyup = false;
      event.preventDefault();
      return;
    }
    if (!isRecording) return;
    heldModifiers = formatModifiers(event);
    handlers.onChange();
  });

  // ほかの項目やほかのウィンドウへ移ったら、記録をやめる。やめないと、ホットキーが止まったままになる
  button.addEventListener('blur', cancel);

  return { isRecording: () => isRecording, heldModifiers: () => heldModifiers };
}

// 카드 이미지 저장·복사: 배지 카드, 주간 요약 카드, 시 액자가 함께 씁니다.

/** Save a canvas as a PNG (the desktop app asks where; the iPad app opens the share sheet). */
export function saveCard(card, fileName) {
  if (window.desktop?.shareImage) {
    window.desktop.shareImage(card.toDataURL('image/png'), `${fileName}.png`).catch((error) => console.warn('Could not share the card.', error));
    return;
  }
  const a = document.createElement('a');
  a.href = card.toDataURL('image/png');
  a.download = `${fileName}.png`;
  a.click();
}

/** Copy a canvas to the clipboard. Returns true when it worked. */
export async function copyCard(card) {
  try {
    const blob = await new Promise((resolve) => card.toBlob(resolve, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch (error) {
    console.warn('Could not copy the card.', error);
    return false;
  }
}

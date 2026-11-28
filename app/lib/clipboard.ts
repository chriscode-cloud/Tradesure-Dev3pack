/**
 * Copy text to the system clipboard.
 *
 * `navigator.clipboard` is only available in secure contexts and can be
 * blocked by permissions. Fall back to a hidden textarea so copying works on
 * plain HTTP / LAN origins too. Returns whether the copy actually succeeded.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof document === "undefined") return false;

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied or unavailable — try the legacy path below.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  // iOS Safari needs contentEditable + a real selection range to copy.
  textarea.contentEditable = "true";
  const selection = document.getSelection();
  const previousRange = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand("copy");
    selection?.removeAllRanges();
    if (previousRange) selection?.addRange(previousRange);
    return ok;
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

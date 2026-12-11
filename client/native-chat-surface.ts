interface ChatFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NativeChatSurface extends ChatFrame {
  viewport: unknown;
}

interface ChatElement {
  readonly isConnected: boolean;
  readonly ownerDocument: { defaultView: ChatWindow | null };
  readonly parentElement: ChatElement | null;
  readonly style?: { zIndex: string };
  closest(selector: string): ChatElement | null;
  getBoundingClientRect(): ChatFrame;
  checkVisibility?(options: { opacityProperty: boolean; visibilityProperty: boolean }): boolean;
}

interface ChatWindow {
  ResizeObserver: new (notify: () => void) => {
    observe(element: ChatElement): void;
    disconnect(): void;
  };
  MutationObserver: new (notify: () => void) => {
    observe(element: ChatElement, options: { attributes: true; attributeFilter: string[] }): void;
    disconnect(): void;
  };
  addEventListener(type: "resize" | "scroll", listener: (event: { target: unknown }) => void, capture?: boolean): void;
  removeEventListener(type: "resize" | "scroll", listener: (event: { target: unknown }) => void, capture?: boolean): void;
  requestAnimationFrame(callback: () => void): number;
  cancelAnimationFrame(frame: number): void;
}

function chatFooter(anchor: unknown) {
  const node = anchor as Partial<ChatElement> | null;
  return node?.closest?.('[data-testid="plugin-chat-footer-items"]');
}

export function discoverNativeChatSurface(anchor: unknown): ChatElement | null {
  // In 0.20.3 the footer is under the transcript viewport, outside its translated rows.
  // AgentPanel's web ComposerDock renders the composer in a separate sibling branch.
  return chatFooter(anchor)?.closest('[data-testid="agent-chat-scroll"]') ?? null;
}

export function raisePlaygroundForEditing(anchor: unknown): (() => void) | undefined {
  const style = chatFooter(anchor)?.style;
  if (!style) return;
  // The footer creates a stacking context above which a descendant alone cannot draw.
  const previous = style.zIndex;
  const raised = "20";
  style.zIndex = raised;
  return () => {
    if (style.zIndex === raised) style.zIndex = previous;
  };
}

export function observeNativeChatSurface(
  anchor: unknown,
  onChange: (surface: NativeChatSurface | null) => void,
): () => void {
  const viewport = discoverNativeChatSurface(anchor);
  const browser = viewport?.ownerDocument.defaultView;
  if (!viewport || !browser) {
    onChange(null);
    return () => {};
  }

  const ancestors = new Set<unknown>();
  for (let element = viewport.parentElement; element; element = element.parentElement) {
    ancestors.add(element);
  }
  let previous: NativeChatSurface | null | undefined;
  let frame: number | undefined;

  function measure() {
    frame = undefined;
    if (!viewport) return;
    const { left, top, width, height } = viewport.getBoundingClientRect();
    const visible = viewport.isConnected && width > 0 && height > 0 &&
      (viewport.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true);
    const next = visible ? { viewport, left, top, width, height } : null;
    if (next === null ? previous === null :
      previous?.left === left && previous.top === top && previous.width === width && previous.height === height) {
      return;
    }
    previous = next;
    onChange(next);
  }

  function schedule() {
    if (browser && frame === undefined) frame = browser.requestAnimationFrame(measure);
  }

  function onAncestorScroll(event: { target: unknown }) {
    // Transcript scrolling moves the footer, but keeps the viewport rect fixed.
    if (event.target === viewport?.ownerDocument || ancestors.has(event.target)) schedule();
  }

  const resize = new browser.ResizeObserver(schedule);
  resize.observe(viewport);
  // Retained desktop tabs use display:none, and a split pane can move without resizing.
  const mutations = new browser.MutationObserver(schedule);
  const attributes = ["class", "style", "hidden"];
  for (let element: ChatElement | null = viewport; element; element = element.parentElement) {
    mutations.observe(element, { attributes: true, attributeFilter: attributes });
  }
  browser.addEventListener("resize", schedule);
  browser.addEventListener("scroll", onAncestorScroll, true);
  measure();

  return () => {
    resize.disconnect();
    mutations.disconnect();
    browser.removeEventListener("resize", schedule);
    browser.removeEventListener("scroll", onAncestorScroll, true);
    if (frame !== undefined) browser.cancelAnimationFrame(frame);
  };
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Camera } from './camera';
import { attachInput } from './input';

afterEach(() => vi.unstubAllGlobals());

describe('menu input', () => {
  it('routes range slider Back and arrows to the menu, allowing native adjustment when requested', () => {
    class Input { type = 'range'; }
    class TextArea {}
    const events = new Map<string, EventListener>();
    vi.stubGlobal('HTMLInputElement', Input);
    vi.stubGlobal('HTMLTextAreaElement', TextArea);
    vi.stubGlobal('window', {
      addEventListener: (name: string, callback: EventListener) => events.set(name, callback),
      removeEventListener: vi.fn(),
    });
    const canvas = { addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as HTMLCanvasElement;
    let tvNavigation = false;
    const onMenuArrow = vi.fn((dx: number) => tvNavigation && dx === 0);
    const onCloseMenu = vi.fn();
    const controller = attachInput({
      canvas, camera: new Camera(100, 100), getScreen: () => ({ w: 100, h: 100 }),
      getLayout: () => 'tv', isMenuFocused: () => true, isMinimapFocused: () => false,
      onMenuArrow, onOpenMenu: vi.fn(), onFocusMenu: vi.fn(), onCloseMenu,
      onFocusSlide: vi.fn(), onUser: vi.fn(), onTogglePause: vi.fn(), onResetCamera: vi.fn(),
    });
    const send = (code: string, key = code) => {
      const event = { code, key, target: new Input(), preventDefault: vi.fn() };
      events.get('keydown')!(event as unknown as Event);
      return event;
    };
    expect(send('ArrowRight').preventDefault).not.toHaveBeenCalled();
    expect(onMenuArrow).toHaveBeenLastCalledWith(1, 0);
    expect(send('ArrowDown').preventDefault).not.toHaveBeenCalled();
    tvNavigation = true;
    expect(send('ArrowDown').preventDefault).toHaveBeenCalled();
    expect(onMenuArrow).toHaveBeenLastCalledWith(0, 1);
    expect(send('BrowserBack').preventDefault).toHaveBeenCalled();
    expect(onCloseMenu).toHaveBeenCalledOnce();
    controller.destroy();
  });

  it('calls Escape back only when the menu is not focused', () => {
    class Input { type = 'range'; }
    class TextArea {}
    const events = new Map<string, EventListener>();
    vi.stubGlobal('HTMLInputElement', Input);
    vi.stubGlobal('HTMLTextAreaElement', TextArea);
    vi.stubGlobal('window', {
      addEventListener: (name: string, callback: EventListener) => events.set(name, callback),
      removeEventListener: vi.fn(),
    });
    const canvas = { addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as HTMLCanvasElement;
    const onEscape = vi.fn();
    const controller = attachInput({
      canvas, camera: new Camera(100, 100), getScreen: () => ({ w: 100, h: 100 }),
      getLayout: () => 'tv', isMenuFocused: () => false, isMinimapFocused: () => false,
      onMenuArrow: vi.fn(), onOpenMenu: vi.fn(), onFocusMenu: vi.fn(), onCloseMenu: vi.fn(),
      onFocusSlide: vi.fn(), onUser: vi.fn(), onTogglePause: vi.fn(), onResetCamera: vi.fn(),
      onEscape,
    });
    const send = () => events.get('keydown')!({ code: 'Escape', key: 'Escape', target: {}, preventDefault: vi.fn() } as unknown as Event);
    send();
    expect(onEscape).toHaveBeenCalledOnce();
    controller.destroy();
  });
});

export interface TouchInputState {
  active: boolean;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  firing: boolean;
  dash: boolean;
  ability: boolean;
}

export class VirtualControls {
  private container: HTMLElement;
  private moveKnob: HTMLElement;
  private aimKnob: HTMLElement;
  private moveTouchId: number | null = null;
  private aimTouchId: number | null = null;
  private moveCenter = { x: 0, y: 0 };
  private aimCenter = { x: 0, y: 0 };

  state: TouchInputState = {
    active: false,
    moveX: 0,
    moveY: 0,
    aimX: 1,
    aimY: 0,
    firing: false,
    dash: false,
    ability: false,
  };

  constructor(root: HTMLElement) {
    this.container = root;
    const moveZone = root.querySelector('#touch-move') as HTMLElement;
    const aimZone = root.querySelector('#touch-aim') as HTMLElement;
    const dashBtn = root.querySelector('#touch-dash') as HTMLElement;
    const abilityBtn = root.querySelector('#touch-ability') as HTMLElement;
    this.moveKnob = root.querySelector('#touch-move-knob') as HTMLElement;
    this.aimKnob = root.querySelector('#touch-aim-knob') as HTMLElement;

    const showTouch = () => {
      if (!this.state.active) {
        this.state.active = true;
        this.container.classList.remove('hidden');
      }
    };

    window.addEventListener('touchstart', showTouch, { passive: true, once: true });

    moveZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.moveTouchId = t.identifier;
      const rect = moveZone.getBoundingClientRect();
      this.moveCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.updateStick(t, this.moveCenter, this.moveKnob, 'move');
    });

    aimZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.aimTouchId = t.identifier;
      const rect = aimZone.getBoundingClientRect();
      this.aimCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.updateStick(t, this.aimCenter, this.aimKnob, 'aim');
    });

    window.addEventListener(
      'touchmove',
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === this.moveTouchId) {
            this.updateStick(t, this.moveCenter, this.moveKnob, 'move');
          } else if (t.identifier === this.aimTouchId) {
            this.updateStick(t, this.aimCenter, this.aimKnob, 'aim');
          }
        }
      },
      { passive: true }
    );

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.moveTouchId) {
          this.moveTouchId = null;
          this.state.moveX = 0;
          this.state.moveY = 0;
          this.moveKnob.style.transform = 'translate(-50%, -50%)';
        }
        if (t.identifier === this.aimTouchId) {
          this.aimTouchId = null;
          this.state.firing = false;
          this.aimKnob.style.transform = 'translate(-50%, -50%)';
        }
      }
    };

    window.addEventListener('touchend', endTouch, { passive: true });
    window.addEventListener('touchcancel', endTouch, { passive: true });

    dashBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.state.dash = true;
    });
    dashBtn.addEventListener('touchend', () => {
      this.state.dash = false;
    });

    abilityBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.state.ability = true;
    });
    abilityBtn.addEventListener('touchend', () => {
      this.state.ability = false;
    });
  }

  private updateStick(
    touch: Touch,
    center: { x: number; y: number },
    knob: HTMLElement,
    mode: 'move' | 'aim'
  ): void {
    const maxR = 42;
    const dx = touch.clientX - center.x;
    const dy = touch.clientY - center.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const ox = Math.cos(ang) * clamped;
    const oy = Math.sin(ang) * clamped;
    knob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;

    if (mode === 'move') {
      this.state.moveX = clamped > 6 ? ox / maxR : 0;
      this.state.moveY = clamped > 6 ? oy / maxR : 0;
    } else {
      if (clamped > 8) {
        this.state.aimX = Math.cos(ang);
        this.state.aimY = Math.sin(ang);
        this.state.firing = true;
      } else {
        this.state.firing = false;
      }
    }
  }
}

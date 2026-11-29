// One render loop that sleeps between inputs. Parts register an `update(dt, now)` that answers
// { changed, active }: `changed` means the picture must be redrawn, `active` means keep the loop running (playback, motion).
export class FrameLoop {
  #tasks = [];
  #render;
  #frame = null;
  #dirty = true;
  #last = null;
  #disposed = false;

  constructor(render) {
    this.#render = render;
  }

  add(task) {
    this.#tasks.push(task);
    return task;
  }

  invalidate = () => {
    this.#dirty = true;
    if (this.#frame === null && !this.#disposed) this.#frame = requestAnimationFrame((now) => this.#draw(now));
  };

  #draw(now) {
    this.#frame = null;
    if (this.#disposed) return;
    const dt = this.#last === null ? 1 / 60 : Math.min(0.25, (now - this.#last) / 1000);
    this.#last = now;
    let active = false;
    for (const task of this.#tasks) {
      const result = task.update(dt, now / 1000);
      if (result?.changed) this.#dirty = true;
      active ||= Boolean(result?.active);
    }
    if (this.#dirty) {
      this.#render();
      this.#dirty = false;
    }
    if (active) this.invalidate();
    else this.#last = null;
  }

  dispose() {
    this.#disposed = true;
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
  }
}

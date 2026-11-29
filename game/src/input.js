// Tumbleforge input: mouse + keyboard for the desktop browser. The mouse
// grabs parts with a spring (so a flick throws them), drags out beams, ropes
// and springs, and places balls, boxes and wheels. Keys 1-0 switch tools,
// Space pauses, Z undoes, C clears, G toggles gravity.
import { TOOLS } from './config.js';

export class Input {
  constructor(canvas, toWorld) {
    this.canvas = canvas;
    this.toWorld = toWorld;
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null;
    this.dragging = null; // {particle, strength} while grabbing a part
    this.ghost = null;
    this.tool = 'grab';
    this.material = 'wood';
    this.handlers = {};
    this.bind();
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  emit(event, data) {
    this.handlers[event]?.(data);
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: true };
      this.dragStart = p;
      this.emit('down', { ...p, button: e.button });
    });
    c.addEventListener('mousemove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: this.mouse.down };
      this.emit('move', p);
    });
    window.addEventListener('mouseup', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = { x: p.x, y: p.y, down: false };
      this.emit('up', { ...p, start: this.dragStart });
      this.dragStart = null;
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const tool = Object.values(TOOLS).find((t) => t.key === e.key);
      if (tool) {
        this.setTool(tool.id);
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        this.emit('pause');
      } else if (e.key === 'z' || e.key === 'Z') {
        this.emit('undo');
      } else if (e.key === 'c' || e.key === 'C') {
        this.emit('clear');
      } else if (e.key === 'g' || e.key === 'G') {
        this.emit('gravity');
      } else if (e.key === 'm' || e.key === 'M') {
        this.emit('mute');
      }
    });
  }

  setTool(id) {
    if (!TOOLS[id]) return;
    this.tool = id;
    this.ghost = null;
    this.emit('tool', id);
  }

  setMaterial(material) {
    this.material = material;
    this.emit('material', material);
  }
}

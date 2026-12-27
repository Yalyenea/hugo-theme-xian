// Orthographic projection of a spherical Fibonacci lattice. Each link owns one
// position on the globe and one on its topic's smaller sphere.
class WeeklyGlobe {
  constructor(ctx, topics, links) {
    this.ctx = ctx;
    this.topics = topics;
    this.reset();
    for (const topic of topics) {
      topic.links = links.filter(link => link.topic === topic.id);
      topic.count = topic.links.length;
      topic.spacing = topic.count ? Math.sqrt(Math.PI / topic.count) : 0;
    }
    this.nodes = topics.flatMap(topic => topic.links);
    this.spacing = Math.sqrt(Math.PI / this.nodes.length);
    this.tile(this.lattice(this.nodes.length), topics, 0);
    this.arrangeGroups();
  }

  lattice(n) {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: n }, (_, i) => {
      const y = (2 * i + 1) / n - 1;
      const r = Math.sqrt(1 - y * y);
      return { x: r * Math.cos(i * goldenAngle), y, z: r * Math.sin(i * goldenAngle) };
    });
  }

  // Cut the surface by rank, so even the smallest region gets exactly its
  // allocation and publishing a new issue never leaves holes at the seams.
  tile(points, topics, depth) {
    if (topics.length === 1) {
      const topic = topics[0];
      const local = this.lattice(points.length);
      this.order(points);
      this.order(local);
      topic.links.forEach((link, i) => {
        link.category = topic;
        link.globe = points[i];
        link.localPoint = local[i];
      });
      return;
    }
    const middle = Math.floor(topics.length / 2);
    const first = topics.slice(0, middle);
    const count = first.reduce((sum, topic) => sum + topic.count, 0);
    const rank = [
      p => p.x + .25 * p.y - .16 * p.z,
      p => p.y - .35 * p.x + .28 * p.z,
      p => p.z + .36 * p.x - .21 * p.y,
    ][depth % 3];
    points.sort((a, b) => rank(a) - rank(b));
    this.tile(points.slice(0, count), first, depth + 1);
    this.tile(points.slice(count), topics.slice(middle), depth + 1);
  }

  // Consecutive links follow neighbouring latitudes for keyboard browsing.
  order(points) {
    const rows = Math.ceil(Math.sqrt(points.length) / 2);
    for (const p of points) {
      const row = Math.floor((p.y + 1) * rows);
      p.order = row + (Math.atan2(p.x, p.z) + Math.PI) / (2 * Math.PI);
    }
    points.sort((a, b) => a.order - b.order);
  }

  arrangeGroups() {
    const [core, ...rest] = [...this.topics].sort((a, b) => b.count - a.count);
    const satellites = rest.filter((_, i) => i % 2 === 0).concat(rest.filter((_, i) => i % 2).reverse());
    for (const topic of this.topics) {
      const angle = satellites.indexOf(topic) * 2 * Math.PI / satellites.length - Math.PI / 2;
      const offset = topic === core ? 0 : .68;
      topic.cx = Math.cos(angle) * offset;
      topic.cy = Math.sin(angle) * offset;
      topic.size = .317 * Math.sqrt(topic.count / core.count);
    }
  }

  reset() {
    this.rotation = [1,0,0, 0,1,0, 0,0,1];
    this.turn(-.78, .15);
  }

  // Rotate about the screen-space axis perpendicular to the drag. Keeping the
  // full basis allows a continuous turn through either pole.
  turn(dx, dy) {
    const angle = Math.hypot(dx, dy);
    if (!angle) return;
    const a = -dy / angle, b = dx / angle;
    const c = Math.cos(angle), s = Math.sin(angle);
    const m = this.rotation;
    for (let i = 0; i < 3; i++) {
      const x = m[i], y = m[i + 3], z = m[i + 6];
      const k = (a * x + b * y) * (1 - c);
      m[i] = c * x + b * s * z + a * k;
      m[i + 3] = c * y - a * s * z + b * k;
      m[i + 6] = c * z + (a * y - b * x) * s;
    }
  }

  facing(links, grouped) {
    let u = 0, v = 0, w = 0;
    for (const link of links) {
      const p = grouped ? link.localPoint : link.globe;
      u += p.x; v += p.y; w += p.z;
    }
    const m = this.rotation;
    const x = m[0] * u + m[1] * v + m[2] * w;
    const y = m[3] * u + m[4] * v + m[5] * w;
    const z = m[6] * u + m[7] * v + m[8] * w;
    const r = Math.hypot(x, y);
    if (r < 1e-8) return { dx: z < 0 ? Math.PI : 0, dy: 0 };
    const angle = Math.atan2(r, z);
    return { dx: -angle * x / r, dy: -angle * y / r };
  }

  project(cx, cy, radius, t) {
    const m = this.rotation;
    for (const topic of this.topics) {
      const x = cx + radius * t * topic.cx;
      const y = cy + radius * t * topic.cy;
      const size = radius * (1 - t + t * topic.size);
      const dot = Math.min(28, .65 * radius * ((1 - t) * this.spacing + t * topic.size * topic.spacing));
      for (const node of topic.links) {
        const a = node.globe, b = node.localPoint;
        const u = a.x + (b.x - a.x) * t;
        const v = a.y + (b.y - a.y) * t;
        const w = a.z + (b.z - a.z) * t;
        node.dx = m[0] * u + m[1] * v + m[2] * w;
        node.dy = m[3] * u + m[4] * v + m[5] * w;
        node.z = m[6] * u + m[7] * v + m[8] * w;
        node.x = x + size * node.dx;
        node.y = y + size * node.dy;
        node.dot = dot;
      }
    }
  }

  hit(visible, x, y) {
    let closest = null, distance = Infinity;
    for (const node of visible) {
      if (node.z <= .04) continue;
      const d = (node.x - x) ** 2 + (node.y - y) ** 2;
      if (d < distance && d <= Math.max(10, node.dot * 1.5) ** 2) {
        closest = node;
        distance = d;
      }
    }
    return closest;
  }

  draw(width, height, active, highlight, selected, related) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);
    const focused = selected?.z > 0 ? selected : null;
    for (const topic of this.topics) {
      ctx.fillStyle = topic.colorCSS;
      const muted = highlight && topic.id !== highlight;
      for (const node of topic.links) {
        const { x, y, z, dot } = node;
        if (z <= 0 || x < -dot || x > width + dot || y < -dot || y > height + dot) continue;
        const match = active.has(node.id) && !muted;
        const light = .44 + .48 * z - .13 * node.dx - .19 * node.dy;
        ctx.globalAlpha = light * (match ? focused ? .52 : 1 : .12);
        const r = match && active.size < 100 ? Math.max(3, dot) : dot;
        ctx.beginPath();
        ctx.ellipse(x, y, Math.max(.23, r * z), r, Math.atan2(node.dy, node.dx), 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (!focused) return;
    const { x, y, dot } = focused;
    ctx.strokeStyle = focused.category.colorCSS;
    ctx.lineWidth = 1;
    for (const node of related) {
      if (node.z <= 0 || !active.has(node.id)) continue;
      const dx = node.x - x, dy = node.y - y;
      ctx.globalAlpha = .42;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + .5 * dx + .18 * dy, y + .5 * dy - .18 * dx, node.x, node.y);
      ctx.stroke();
      ctx.globalAlpha = .95;
      ctx.fillStyle = node.category.colorCSS;
      ctx.beginPath();
      ctx.arc(node.x, node.y, Math.max(2.5, node.dot), 0, 2 * Math.PI);
      ctx.fill();
    }
    const r = Math.max(4, dot * 1.18);
    ctx.globalAlpha = 1;
    ctx.fillStyle = focused.category.colorCSS;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 2 * Math.PI); ctx.stroke();
  }
}

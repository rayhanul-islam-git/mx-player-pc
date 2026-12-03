(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

  // =========================================================
  // 1. 60 FPS Interactive 3D Canvas (Wireframe Prism + Field)
  // =========================================================
  const canvas = document.getElementById('mx-3d-canvas');
  if (canvas && !prefersReducedMotion) {
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let scrollY = window.scrollY;

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener(
      'mousemove',
      (e) => {
        mouse.tx = (e.clientX / width - 0.5) * 2;
        mouse.ty = (e.clientY / height - 0.5) * 2;
      },
      { passive: true }
    );
    window.addEventListener(
      'scroll',
      () => {
        scrollY = window.scrollY;
      },
      { passive: true }
    );

    // 3D Particles in depth space
    const particleCount = width < 700 ? 34 : 68;
    const particles = Array.from({ length: particleCount }, () => ({
      x: (Math.random() - 0.5) * 1600,
      y: (Math.random() - 0.5) * 1100,
      z: Math.random() * 900 + 140,
      r: Math.random() * 2.1 + 0.9,
      vz: Math.random() * 0.45 + 0.18,
    }));

    // 3D Octahedron / Play-Prism Wireframe vertices & edges
    const prismVerts = [
      { x: 0, y: -1.2, z: 0 },
      { x: 1.15, y: 0, z: 0 },
      { x: 0, y: 0, z: 1.15 },
      { x: -1.15, y: 0, z: 0 },
      { x: 0, y: 0, z: -1.15 },
      { x: 0, y: 1.2, z: 0 },
    ];
    const prismEdges = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [5, 1], [5, 2], [5, 3], [5, 4],
      [1, 2], [2, 3], [3, 4], [4, 1],
    ];

    function rotate3D(p, ax, ay) {
      const cosY = Math.cos(ay);
      const sinY = Math.sin(ay);
      const x1 = p.x * cosY - p.z * sinY;
      const z1 = p.x * sinY + p.z * cosY;

      const cosX = Math.cos(ax);
      const sinX = Math.sin(ax);
      const y2 = p.y * cosX - z1 * sinX;
      const z2 = p.y * sinX + z1 * cosX;

      return { x: x1, y: y2, z: z2 };
    }

    let t = 0;
    function render() {
      t += 0.0055;
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      ctx.clearRect(0, 0, width, height);

      const focal = 520;
      const cx = width * 0.5 + mouse.x * 28;
      const cy = height * 0.42 + mouse.y * 20;

      // Project & draw 3D depth particles + soft constellation links
      const projected = [];
      for (const p of particles) {
        p.z -= p.vz;
        if (p.z < 90) {
          p.z = 1040;
          p.x = (Math.random() - 0.5) * 1600;
          p.y = (Math.random() - 0.5) * 1100;
        }
        const scale = focal / p.z;
        const sx = cx + (p.x + mouse.x * 80) * scale;
        const sy = cy + (p.y - scrollY * 0.16 + mouse.y * 55) * scale;
        const alpha = Math.max(0.05, Math.min(0.65, (1 - p.z / 1080) * (isLight ? 0.52 : 0.72)));

        if (sx >= -40 && sx <= width + 40 && sy >= -40 && sy <= height + 40) {
          projected.push({ sx, sy, alpha, r: p.r * scale * 1.4 });
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(0.8, p.r * scale * 1.35), 0, Math.PI * 2);
          ctx.fillStyle = isLight
            ? `rgba(2, 136, 209, ${alpha})`
            : `rgba(41, 182, 246, ${alpha})`;
          ctx.fill();
        }
      }

      // Connect nearby 3D points
      ctx.lineWidth = 0.8;
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const dx = projected[i].sx - projected[j].sx;
          const dy = projected[i].sy - projected[j].sy;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            const lineAlpha = (1 - dist / 135) * (isLight ? 0.14 : 0.18);
            ctx.beginPath();
            ctx.moveTo(projected[i].sx, projected[i].sy);
            ctx.lineTo(projected[j].sx, projected[j].sy);
            ctx.strokeStyle = isLight
              ? `rgba(21, 101, 192, ${lineAlpha})`
              : `rgba(56, 189, 248, ${lineAlpha})`;
            ctx.stroke();
          }
        }
      }

      // Floating 3D Geometric Wireframe Prism (upper-right ambient depth)
      const prismCenterX = width > 900 ? width * 0.84 : width * 0.78;
      const prismCenterY = 230 - scrollY * 0.12;
      const prismScale = width > 900 ? 115 : 72;
      const ax = t * 0.8 + mouse.y * 0.6;
      const ay = t * 1.1 + mouse.x * 0.8;

      const pVerts = prismVerts.map((v) => {
        const r = rotate3D(v, ax, ay);
        const s = 420 / (420 + r.z * 90);
        return {
          x: prismCenterX + r.x * prismScale * s,
          y: prismCenterY + r.y * prismScale * s,
        };
      });

      ctx.lineWidth = 1.25;
      ctx.strokeStyle = isLight ? 'rgba(2, 136, 209, 0.22)' : 'rgba(41, 182, 246, 0.26)';
      for (const [a, b] of prismEdges) {
        ctx.beginPath();
        ctx.moveTo(pVerts[a].x, pVerts[a].y);
        ctx.lineTo(pVerts[b].x, pVerts[b].y);
        ctx.stroke();
      }

      requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
  }

  // =========================================================
  // 2. Magnetic 3D Tilt + Dynamic Spotlight Sheen on Cards
  // =========================================================
  if (!prefersReducedMotion && !isTouchDevice) {
    const tiltTargets = document.querySelectorAll(
      '[data-tilt], .feature-card, .info-card, .download-card'
    );

    tiltTargets.forEach((el) => {
      const maxTilt = Number(el.getAttribute('data-tilt-max')) || 7;

      el.addEventListener('mousemove', (e) => {
        const rect = el.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        const rx = (0.5 - py) * maxTilt * 2;
        const ry = (px - 0.5) * maxTilt * 2;

        el.style.setProperty('--mx-x', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--mx-y', `${(py * 100).toFixed(1)}%`);
        el.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(4px)`;
      });

      el.addEventListener('mouseleave', () => {
        el.style.transform = '';
      });
    });
  }

  // =========================================================
  // 3. 3D Scroll-Reveal Depth Observer
  // =========================================================
  const revealEls = document.querySelectorAll(
    '.feature-card, .info-card, .download-card, .window-shell'
  );

  if (!prefersReducedMotion && 'IntersectionObserver' in window) {
    revealEls.forEach((el) => el.classList.add('reveal-3d'));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => io.observe(el));
  }
})();

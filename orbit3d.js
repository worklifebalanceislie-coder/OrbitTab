// МОДУЛЬ 3D-ОРБИТАЛЬНОЙ СИСТЕМЫ (orbit3d.js)
let orbit3DAnimationId = null;

function stopOrbit3D() {
  if (orbit3DAnimationId) {
    cancelAnimationFrame(orbit3DAnimationId);
    orbit3DAnimationId = null;
  }
}

function renderOrbit3D(grid, allElements) {
  stopOrbit3D();

  const scene = document.createElement("div");
  scene.className = "orbit3d-scene";

  const space = document.createElement("div");
  space.className = "orbit3d-space";
  scene.appendChild(space);

  let hoveredPlanet = null;
  let draggedPlanet = null;
  let dropTargetPlanet = null;
  const planes = [];
  const activePlanets = [];

  /* Текст на планетах убран (на глубине он ломается) — показываем
     подсказку под плиткой при наведении */
  const hint = document.createElement("div");
  hint.className = "orbit3d-hint";
  scene.appendChild(hint);
  let hintFor = null;
  const hintShow = (p, text) => {
    hintFor = p;
    hint.textContent = text;
    hint.classList.add("show");
  };
  const hintHide = () => {
    hintFor = null;
    hint.classList.remove("show");
  };
  const hintTextOf = el => {
    const t = el.querySelector(".tile-title") || el.querySelector(".add-text");
    return t ? t.textContent.trim() : "";
  };

  // 1. Центральная звезда (первый элемент)
  const centerEl = allElements.at(0);
  centerEl.classList.add("orbit3d-center", "sphere-3d");
  centerEl.style.zIndex = "30";
  space.appendChild(centerEl);

  const planets = allElements.slice(1);
  if (planets.length === 0) {
    grid.appendChild(scene);
    snapToInt(scene);
    snapSpaceCenter();
    return;
  }

  /* Центрируем по целым пикселям: left:50% от нечётной ширины даёт
     полупиксель, на котором раструются текст и иконки (размытость) */
  let spaceCx = 0, spaceCy = 0;
  function snapSpaceCenter() {
    const cx = Math.round(space.clientWidth / 2);
    const cy = Math.round(space.clientHeight / 2);
    spaceCx = cx;
    spaceCy = cy;
    centerEl.style.left = cx + "px";
    centerEl.style.top = cy + "px";
    planes.forEach(pl => { pl.style.left = cx + "px"; pl.style.top = cy + "px"; });
    activePlanets.forEach(p => { p.el.style.left = cx + "px"; p.el.style.top = cy + "px"; });
  }

  // Настройки наклонных орбит
  const orbitConfigs = [
    { rx: 64, ry: -14, radius: 205, speed: 0.0040 },
    { rx: 60, ry: 18,  radius: 280, speed: -0.0028 },
    { rx: 68, ry: -10, radius: 355, speed: 0.0021 },
    { rx: 56, ry: 22,  radius: 425, speed: -0.0016 }
  ];

  // Вписываем сцену в доступную ширину через сами размеры орбит.
  // Раньше применялся CSS transform: scale() — он размывает кнопки
  // и смещает сцену в зависимости от разрешения экрана.
  let ringsNeeded = 0, capacityTotal = 0;
  while (capacityTotal < planets.length) { ringsNeeded++; capacityTotal += ringsNeeded * 5; }
  ringsNeeded = Math.max(1, ringsNeeded);

  const lastRingIdx = Math.min(ringsNeeded - 1, orbitConfigs.length - 1);
  const availW = grid.clientWidth || 900;
  const fitK = Math.max(0.5, Math.min(1, (availW - 150) / (2 * orbitConfigs[lastRingIdx].radius)));
  if (fitK < 1) orbitConfigs.forEach(c => { c.radius = Math.round(c.radius * fitK); });
  const sizeK = Math.max(0.75, fitK);

  /* Глубина передаётся transform: scale(), а не размером (width/height):
     переписывание размера каждый кадр — это layout + полная перерастровка
     сферы, и край круга «прыгает» целыми пикселями. Вместо этого планета
     в layout имеет максимальный размер (на максимальной глубине scale=1
     и содержимое совпадает с прежним), а на кадрах только масштабируется —
     всегда вниз, поэтому растёр не размывается. Содержимое (иконки,
     отступы) заложено сразу под этот максимум через --pk. */
  const perspective = 1100;
  const maxRadiusUsed = orbitConfigs.slice(0, lastRingIdx + 1)
    .reduce((m, c) => Math.max(m, c.radius), 0);
  const oPk = maxRadiusUsed > 0 ? perspective / (perspective - maxRadiusUsed) : 1;

  let cursor = 0;
  let orbitIdx = 0;

  while (cursor < planets.length) {
    const config = orbitConfigs.at(orbitIdx % orbitConfigs.length);
    const capacity = (orbitIdx + 1) * 5;
    const ringItems = planets.slice(cursor, cursor + capacity);

    // Визуальное кольцо орбиты
    const plane = document.createElement("div");
    plane.className = "orbit3d-plane";
    plane.style.width = (config.radius * 2) + "px";
    plane.style.height = (config.radius * 2) + "px";
    plane.style.transform = `translate(-50%, -50%) rotateX(${config.rx}deg) rotateY(${config.ry}deg)`;
    plane.style.zIndex = "1";

    const ringVisual = document.createElement("div");
    ringVisual.className = "orbit3d-ring";
    plane.appendChild(ringVisual);
    space.appendChild(plane);
    planes.push(plane);

    // Индивидуальное состояние паузы для текущей орбиты
    const orbitState = { isPaused: false };

    const count = ringItems.length;
    const angleStep = (Math.PI * 2) / count;

    const radX = (config.rx * Math.PI) / 180;
    const radY = (config.ry * Math.PI) / 180;
    const cosX = Math.cos(radX);
    const sinX = Math.sin(radX);
    const cosY = Math.cos(radY);
    const sinY = Math.sin(radY);

    ringItems.forEach((el, i) => {
      const sizeSeed = ((orbitIdx * 7 + i * 13) % 26);
      /* Чётный размер: translate(-50%) даёт целые пиксели — текст и кнопки
         рендерятся резко, без подпиксельного размытия */
      let size = Math.round((el.classList.contains("add-tile") ? 78 : (70 + sizeSeed)) * sizeK
        * (typeof cfg !== "undefined" && cfg && cfg.tileScale ? cfg.tileScale : 1));
      if (size % 2) size++;

      el.classList.add("orbit3d-planet", "sphere-3d");
      /* layout — под максимальную глубину (дажная, чтобы translate(-50%)
         давал целые пиксели), фактический масштаб задаёт transform */
      let layoutSize = Math.ceil(size * oPk);
      if (layoutSize % 2) layoutSize++;
      el.style.width = layoutSize + "px";
      el.style.height = layoutSize + "px";
      el.style.setProperty("--pk", oPk.toFixed(4));
      el.style.left = "50%";
      el.style.top = "50%";

      space.appendChild(el);

      const planetObj = {
        el,
        orbitState,
        radius: config.radius,
        angle: i * angleStep + orbitIdx * 0.7,
        speed: config.speed,
        cosX,
        sinX,
        cosY,
        sinY,
        baseSize: size
      };

      // Останавливаем только орбиту этой планеты при наведении или нажатии
      el.addEventListener("mouseenter", () => {
        orbitState.isPaused = true;
        hoveredPlanet = planetObj;
        const txt = hintTextOf(el);
        if (txt) hintShow(planetObj, txt);
      });

      el.addEventListener("mousedown", () => {
        orbitState.isPaused = true;
        hoveredPlanet = planetObj;
      });

      el.addEventListener("mouseleave", () => {
        orbitState.isPaused = false;
        hoveredPlanet = null;
        if (hintFor === planetObj) hintHide();
      });
      // Перетаскивание планеты в 3D
      if (el.dataset.index !== undefined) {
        el.addEventListener("pointerdown", (e) => {
          if (e.button !== 0 || e.target.closest(".tile-act")) return;

          const startX = e.clientX;
          const startY = e.clientY;
          let isDragging = false;

          function onMove(ev) {
            if (!isDragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
              isDragging = true;
              draggedPlanet = planetObj;
              orbitState.isPaused = true;
              document.body.classList.add("is-dragging");
            }
            if (isDragging) {
              const rect = space.getBoundingClientRect();
              planetObj.dragX = ev.clientX - (rect.left + Math.round(rect.width / 2));
              planetObj.dragY = ev.clientY - (rect.top + Math.round(rect.height / 2));

              dropTargetPlanet = null;
              activePlanets.forEach(other => {
                other.el.style.outline = "";
                if (other === planetObj || other.el.dataset.index === undefined) return;
                const dist = Math.hypot(planetObj.dragX - other.lastX, planetObj.dragY - other.lastY);
                if (dist < 60) {
                  dropTargetPlanet = other;
                  other.el.style.outline = "3px dashed #fff";
                }
              });
            }
          }

          function onUp() {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            document.body.classList.remove("is-dragging");

            if (isDragging) {
              if (dropTargetPlanet) {
                dropTargetPlanet.el.style.outline = "";
                const fromIdx = Number(planetObj.el.dataset.index);
                const toIdx = Number(dropTargetPlanet.el.dataset.index);
                const moved = sites.splice(fromIdx, 1).at(0);
                sites.splice(toIdx, 0, moved);
                draggedPlanet = null;
                dropTargetPlanet = null;
                saveSites();
              }
              draggedPlanet = null;
              dropTargetPlanet = null;
              orbitState.isPaused = false;

              window.addEventListener("click", (ce) => {
                ce.preventDefault();
                ce.stopPropagation();
              }, { capture: true, once: true });
            }
          }

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        });
      }

      activePlanets.push(planetObj);
    });

    cursor += capacity;
    orbitIdx++;
  }

  const maxRadius = orbitConfigs[Math.min(orbitIdx - 1, orbitConfigs.length - 1)].radius;
  const sceneH = Math.max(340, Math.round(maxRadius * 1.15 + 150));
  scene.style.height = sceneH + "px";

  grid.appendChild(scene);
  snapToInt(scene);
  snapSpaceCenter();

  // Анимационный цикл
  function animate() {
    activePlanets.forEach(p => {
      /* Глубина — transform: scale() (см. расчёт oPk выше): без layout
         и перерастровки на каждый кадр, без «прыжков» размера по целым
         пикселям. Позиции тоже без округления — движение подпиксовое. */
      const isHovered = (hoveredPlanet === p);
      const depth = (draggedPlanet === p) ? 1.2 : (isHovered ? 1.22 : (p.depth || 1));
      const k = depth / oPk;
      const curSize = p.baseSize * depth;
      /* Планета уменьшилась (уходит назад) — ужимаем иконку, чтобы
         она не вылезала за края плитки */
      p.el.classList.toggle("p-sm", curSize < p.baseSize * 0.85);

      if (draggedPlanet === p) {
        p.el.style.transform =
          `translate(calc(-50% + ${(p.dragX || 0).toFixed(1)}px), calc(-50% + ${(p.dragY || 0).toFixed(1)}px)) scale(${k.toFixed(4)})`;
        p.el.style.zIndex = "100";
        return;
      }

      // Двигаем планету только если её конкретная орбита не на паузе
      if (!p.orbitState.isPaused) {
        p.angle += p.speed;
      }

      const x0 = Math.cos(p.angle) * p.radius;
      const y0 = Math.sin(p.angle) * p.radius;

      const y1 = y0 * p.cosX;
      const z1 = y0 * p.sinX;

      const x2 = x0 * p.cosY + z1 * p.sinY;
      const z2 = -x0 * p.sinY + z1 * p.cosY;

      const perspScale = perspective / (perspective - z2);
      const screenX = x2 * perspScale;
      const screenY = y1 * perspScale;

      p.depth = perspScale;
      p.lastX = screenX;
      p.lastY = screenY;

      p.el.style.transform =
        `translate(calc(-50% + ${screenX.toFixed(1)}px), calc(-50% + ${screenY.toFixed(1)}px)) scale(${k.toFixed(4)})`;

      if (isHovered) {
        p.el.style.zIndex = "60";
      } else {
        p.el.style.zIndex = String(Math.round(30 + z2 / 10));
      }

      /* Подсказка с названием — под плиткой, в координатах сцены */
      if (hintFor === p) {
        hint.style.left = Math.round(spaceCx + screenX) + "px";
        hint.style.top = Math.round(spaceCy + screenY + curSize / 2 + 8) + "px";
      }
    });

    orbit3DAnimationId = requestAnimationFrame(animate);
  }

  animate();
}

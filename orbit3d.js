// МОДУЛЬ 3D-ОРБИТАЛЬНОЙ СИСТЕМЫ (orbit3d.js)
let orbit3DAnimationId = null;

/* Состояние орбит между перерисовками. renderSites() пересоздаёт сцену
   целиком, поэтому без внешнего хранения каждое сохранение сбрасывало
   планеты в начальные позиции, а перестановка при drag&drop «прыгала»
   без анимации. Ключ — data-key плитки (id сайта):
   angle/radius/radX/radY — орбитальные параметры (при перестановке они
   обмениваются местами), x/y — экранный центр для FLIP-перелёта. */
const _orbit3DState = new Map();
/* Старт перелёта нового «Солнца» (центральной плитки) из позиции
   планеты, которую оно заменило: x/y — экранные координаты относительно
   центра сцены. Потребляется при следующем создании центра. */
let _orbit3DCenterFlip = null;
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
  /* Перетаскивание: на паузу ставятся ВСЕ орбиты — цель замирает,
     обмен надёжен, контур-подсказка не «мигает» по движущейся планете */
  let allPaused = false;
  /* Перелёт центральной плитки: новое Солнце (бывшая планета) приезжает
     из своей орбиты в центр, а Солнце, отпущенное без цели, возвращается
     на место. dx/dy — смещение от центра сцены, тухнет до нуля */
  let centerFlip = null;
  if (_orbit3DCenterFlip) {
    centerFlip = { dx: _orbit3DCenterFlip.x, dy: _orbit3DCenterFlip.y, t: 0 };
    _orbit3DCenterFlip = null;
  }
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

  /* Псевдо-планета центра: участвует в выборе цели обмена (и как цель
     при перетаскивании планеты, и как источник при своём перетаскивании).
     lastX/lastY — центр сцены (0,0): центр никогда не двигается сам */
  const centerTarget = {
    el: centerEl,
    key: centerEl.dataset.key || null,
    isCenter: true,
    lastX: 0,
    lastY: 0,
    get baseSize() { return centerEl.offsetWidth || 116; }
  };

  /* --- ПЕРЕТАСКИВАНИЕ СОЛНЦА (центра) --- Солнце можно утащить на
     любую планету — они меняются местами: планета встаёт в центр,
     Солнце уходит на её орбиту. Раньше у центра обработчика не было
     вообще — плитка была «приклеена», и перестановка с участием
     центра была невозможна. */
  centerEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".tile-act")) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;
    let dragX = 0;
    let dragY = 0;

    /* Ближайшая планета с заметным перекрытием (полусумма радиусов) */
    function pickPlanet(px, py) {
      const rect = space.getBoundingClientRect();
      const dx = px - (rect.left + Math.round(rect.width / 2));
      const dy = py - (rect.top + Math.round(rect.height / 2));
      const reachA = (centerEl.offsetWidth || 116) / 2;
      let best = null, bestDist = Infinity;
      activePlanets.forEach(other => {
        if (other.el.dataset.index === undefined) return;
        const dist = Math.hypot(dx - other.lastX, dy - other.lastY);
        const reach = reachA + (other.baseSize || 76) / 2;
        if (dist < reach && dist < bestDist) {
          bestDist = dist;
          best = other;
        }
      });
      return best;
    }
    function showTarget(t) {
      activePlanets.forEach(o => { o.el.style.outline = ""; });
      centerEl.style.outline = "";
      if (t) t.el.style.outline = "3px dashed #fff";
    }

    function onMove(ev) {
      if (!isDragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
        isDragging = true;
        allPaused = true;
        centerFlip = null;
        document.body.classList.add("is-dragging");
        if (window.getSelection) window.getSelection().removeAllRanges();
      }
      if (isDragging) {
        const rect = space.getBoundingClientRect();
        dragX = ev.clientX - (rect.left + Math.round(rect.width / 2));
        dragY = ev.clientY - (rect.top + Math.round(rect.height / 2));
        centerEl.style.zIndex = "100";
        centerEl.style.transform =
          `translate(calc(-50% + ${dragX.toFixed(1)}px), calc(-50% + ${dragY.toFixed(1)}px))`;
        dropTargetPlanet = pickPlanet(ev.clientX, ev.clientY);
        showTarget(dropTargetPlanet);
      }
    }

    function onUp(ev) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      document.body.classList.remove("is-dragging");
      centerEl.style.zIndex = "30";

      if (isDragging) {
        /* Свежий выбор цели по координатам отпускания */
        dropTargetPlanet = pickPlanet(ev.clientX, ev.clientY);
        showTarget(dropTargetPlanet);
        if (dropTargetPlanet) {
          dropTargetPlanet.el.style.outline = "";
          const toIdx = Number(dropTargetPlanet.el.dataset.index);
          const pKey = dropTargetPlanet.key;
          const sp = pKey ? _orbit3DState.get(pKey) : null;
          const cKey = centerTarget.key;
          const sc = cKey ? _orbit3DState.get(cKey) : null;
          if (sp && cKey) {
            if (!sc) {
              sc = { angle: sp.angle, orbitIdx: sp.orbitIdx, x: 0, y: 0 };
              _orbit3DState.set(cKey, sc);
            }
            /* Солнце забирает орбитальный слот планеты и стартует из
               центра сцены (0,0) — оттуда оно и «летело» */
            const t = { angle: sp.angle, orbitIdx: sp.orbitIdx };
            sc.angle = sp.angle; sc.orbitIdx = sp.orbitIdx;
            sp.angle = t.angle; sp.orbitIdx = t.orbitIdx;
            sc.x = 0; sc.y = 0;
            /* Планета становится центром — перелёт из её орбиты */
            sp.x = dropTargetPlanet.lastX || 0;
            sp.y = dropTargetPlanet.lastY || 0;
          }
          _orbit3DCenterFlip = { x: dropTargetPlanet.lastX || 0, y: dropTargetPlanet.lastY || 0 };
          const tmp = sites[0];
          sites[0] = sites[toIdx];
          sites[toIdx] = tmp;
          draggedPlanet = null;
          dropTargetPlanet = null;
          saveSites();
        } else {
          /* Без цели: Солнце возвращается в центр перелётом */
          if (Math.hypot(dragX, dragY) > 1.5) {
            centerFlip = { dx: dragX, dy: dragY, t: 0 };
          } else {
            centerEl.style.transform = "";
          }
        }
        allPaused = false;
        draggedPlanet = null;
        dropTargetPlanet = null;

        /* Клик после перетаскивания не должен открывать сайт */
        const preventClick = (ce) => {
          ce.preventDefault();
          ce.stopPropagation();
        };
        window.addEventListener("click", preventClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", preventClick, { capture: true }), 50);
      }
    }

    function onCancel() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      document.body.classList.remove("is-dragging");
      centerEl.style.zIndex = "30";
      if (isDragging) {
        activePlanets.forEach(o => { o.el.style.outline = ""; });
        if (Math.hypot(dragX, dragY) > 1.5) {
          centerFlip = { dx: dragX, dy: dragY, t: 0 };
        } else {
          centerEl.style.transform = "";
        }
        allPaused = false;
        draggedPlanet = null;
        dropTargetPlanet = null;
        const preventClick = (ce) => {
          ce.preventDefault();
          ce.stopPropagation();
        };
        window.addEventListener("click", preventClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", preventClick, { capture: true }), 50);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  });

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

  // Настройки наклонных орбит. Зазоры между кольцами подобраны под
  // диаметр планеты: проекция эллипса по вертикали сжата cos(rx), поэтому
  // при сильном наклоне (rx 64°) соседние кольца на верхней/нижней
  // дугах сходились до ~25px и планеты «садились друг на друга» —
  // отсюда впечатление «кучи». Меньший rx + шаг радиуса ≥130px дают
  // зазор ≥ диаметра планеты во всех направлениях. ВАЖНО: ry у всех
  // колец одного знака — противоположные знаки «разъезжают» эллипсы
  // в разные стороны и на одном боку зазор схлопывается почти в ноль.
  const orbitConfigs = [
    { rx: 42, ry: 10, radius: 215, speed: 0.0040 },
    { rx: 40, ry: 14, radius: 345, speed: -0.0028 },
    { rx: 39, ry: 10, radius: 475, speed: 0.0021 },
    { rx: 38, ry: 14, radius: 590, speed: -0.0016 }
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
  /* Углы уже расставленных планет всех колец — для проверки свежих
     углов: совпадение угла (даже на разных кольцах) ставит планеты
     на один луч — они слипаются в пару */
  const TAU = Math.PI * 2;
  const placedAngles = [];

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
    /* Сдвиг углов между кольцами (0.9 рад, см. freshAngle ниже) даёт
       соседним кольцам начальные углы в «шахматном» порядке */

    const radX = (config.rx * Math.PI) / 180;
    const radY = (config.ry * Math.PI) / 180;

    const ringObjs = [];
    ringItems.forEach((el, i) => {
      const sizeSeed = ((orbitIdx * 7 + i * 13) % 26);
      /* Чётный размер: translate(-50%) даёт целые пиксели — текст и кнопки
         рендерятся резко, без подпиксельного размытия. Планеты меньше
         прежнего (54–69px против 70–95px): диаметр должен помещаться
         в зазор между кольцами, иначе соседние орбиты слипаются в пары */
      let size = Math.round((el.classList.contains("add-tile") ? 64 : (54 + sizeSeed * 0.6)) * sizeK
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

      /* Восстанавливаем состояние с прошлой перерисовки (угол, радиус,
         наклон орбиты) — система не сбрасывается в начальные позиции.
         Геометрия берётся, только если планета осталась на ТО ЖЕ кольцо:
         при добавлении/удалении сайтов границы колец сдвигаются, и
         сохранённый радиус со старым знаком скорости нового кольца
         «залипал» бы на старой орбите и летел в противоположную сторону.
         Экранные x/y (старт FLIP-перелёта) при этом используем всегда —
         планета плавно приезжает на новое место, а не прыгает. */
      const key = el.dataset.key || null;
      const saved = key ? _orbit3DState.get(key) : null;
      const geo = saved && saved.orbitIdx === orbitIdx ? saved : null;
      /* Свежий угол (сохранённого состояния нет или планета сменила
         кольцо) подбирается так, чтобы не лечь на уже расставленные
         планеты — иначе при добавлении сайта новая планета садилась
         на существующую */
      let freshAngle = i * angleStep + orbitIdx * 0.9;
      if (!geo) {
        for (let guard = 0; guard < 14; guard++) {
          let clash = false;
          for (const a of placedAngles) {
            let d = Math.abs(a - freshAngle) % TAU;
            if (d > Math.PI) d = TAU - d;
            if (d < 0.55) { clash = true; break; }
          }
          if (!clash) break;
          freshAngle += 0.35;
        }
      }
      const planetObj = {
        el,
        key,
        orbitState,
        orbitIdx,
        /* Радиус и наклон — СВОЙСТВА КОЛЬЦА, всегда из конфига: в
           состоянии они устаревали при изменении конфигурации орбит
           (планета ездила по старому радиусу и налезала на соседей).
           Из состояния восстанавливается только угол — единственный
           по-настоящему индивидуальный параметр планеты */
        radius: config.radius,
        angle: geo ? geo.angle : freshAngle,
        radX,
        radY,
        speed: config.speed,
        baseSize: size,
        flip: null,
        savedX: saved ? saved.x : null,
        savedY: saved ? saved.y : null
      };

      /* Вариант рельефа поверхности — стабильный по ключу сайта, чтобы
         после перерисовок планета не меняла «местность» */
      if (key && !el.classList.contains("add-tile")) {
        let hsh = 0;
        for (let ci = 0; ci < key.length; ci++) hsh = (hsh * 31 + key.charCodeAt(ci)) >>> 0;
        el.classList.add("rel-" + (hsh % 4));
      }

      /* Наведение — пауза ИМЕННО ЭТОЙ орбиты: подсказка и увеличение
         читаются на неподвижной планете. Орбита одной планеты — общая
         для кольца, поэтому все планеты кольца замирают синхронно
         (угловое расстояние сохраняется — «кучи» не образуется).
         При перетаскивании ниже ставятся на паузу ВСЕ орбиты. */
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

          /* Выбор цели обмена: ближайшая планета с заметным перекрытием
             (полусумма радиусов). Орбиты при перетаскивании стоят, поэтому
             цель неподвижна. Вызывается и при движении, и ПЕРЕД отпусканием
             по свежим координатам — обмен не зависит от того, успел ли
             последний pointermove обновить состояние. */
          function pickTarget(px, py) {
            const rect = space.getBoundingClientRect();
            const dx = px - (rect.left + Math.round(rect.width / 2));
            const dy = py - (rect.top + Math.round(rect.height / 2));
            const reachA = (planetObj.baseSize || 76) / 2;
            let best = null, bestDist = Infinity;
            /* Центр-Солнце — так же цель обмена: планета, брошенная
               на Солнце, становится центром, а Солнце уходит на её
               орбиту. Центр сидит в (0,0) координат сцены */
            const reachC = reachA + (centerEl.offsetWidth || 116) / 2;
            const distC = Math.hypot(dx, dy);
            if (distC < reachC && distC < bestDist) {
              bestDist = distC;
              best = centerTarget;
            }
            activePlanets.forEach(other => {
              if (other === planetObj || other.el.dataset.index === undefined) return;
              const dist = Math.hypot(dx - other.lastX, dy - other.lastY);
              const reach = reachA + (other.baseSize || 76) / 2;
              if (dist < reach && dist < bestDist) {
                bestDist = dist;
                best = other;
              }
            });
            return best;
          }
          function showTarget(t) {
            activePlanets.forEach(o => { o.el.style.outline = ""; });
            centerEl.style.outline = "";
            if (t) t.el.style.outline = "3px dashed #fff";
          }

          function onMove(ev) {
            if (!isDragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
              isDragging = true;
              draggedPlanet = planetObj;
              orbitState.isPaused = true;
              allPaused = true;
              document.body.classList.add("is-dragging");
              /* Текст плитки не должен выделяться при перетаскивании */
              if (window.getSelection) window.getSelection().removeAllRanges();
            }
            if (isDragging) {
              const rect = space.getBoundingClientRect();
              planetObj.dragX = ev.clientX - (rect.left + Math.round(rect.width / 2));
              planetObj.dragY = ev.clientY - (rect.top + Math.round(rect.height / 2));

              dropTargetPlanet = pickTarget(ev.clientX, ev.clientY);
              showTarget(dropTargetPlanet);
            }
          }

          function onUp(ev) {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            document.body.classList.remove("is-dragging");

            if (isDragging) {
              /* Свежий выбор цели по координатам отпускания: даже если
                 последний pointermove не успел обработать (гонка с
                 событиями), обмен срабатывает по фактическому положению
                 курсора над планетой */
              dropTargetPlanet = pickTarget(ev.clientX, ev.clientY);
              showTarget(dropTargetPlanet);
              if (dropTargetPlanet) {
                dropTargetPlanet.el.style.outline = "";
                const fromIdx = Number(planetObj.el.dataset.index);
                const toIdx = Number(dropTargetPlanet.el.dataset.index);
                const sa = planetObj.key ? _orbit3DState.get(planetObj.key) : null;
                if (dropTargetPlanet.isCenter) {
                  /* Планета брошена на Солнце: планета становится центром,
                     а Солнце уходит на орбиту планеты. Обмен в массиве —
                     именно ПОЗИЦИЯМИ (не «перестановкой»): центр встаёт
                     ровно на индекс планеты, иначе её кольцо не совпадёт
                     с сохранённым orbitIdx и слот потеряется */
                  const cKey = dropTargetPlanet.key;
                  let sb = cKey ? _orbit3DState.get(cKey) : null;
                  if (sa && cKey) {
                    if (!sb) {
                      sb = { angle: sa.angle, orbitIdx: sa.orbitIdx, x: 0, y: 0 };
                      _orbit3DState.set(cKey, sb);
                    }
                    const t = { angle: sa.angle, orbitIdx: sa.orbitIdx };
                    sa.angle = sb.angle; sa.orbitIdx = sb.orbitIdx;
                    sb.angle = t.angle; sb.orbitIdx = t.orbitIdx;
                    /* Бывший центр стартует из центра сцены (0,0) */
                    sb.x = 0; sb.y = 0;
                    /* Старт перелёта нового Солнца — где стояла планета */
                    sa.x = planetObj.lastX || 0;
                    sa.y = planetObj.lastY || 0;
                  }
                  _orbit3DCenterFlip = { x: planetObj.lastX || 0, y: planetObj.lastY || 0 };
                  const tmp = sites[0];
                  sites[0] = sites[fromIdx];
                  sites[fromIdx] = tmp;
                } else {
                /* Обменяем орбитальными параметрами (угол, радиус, наклон):
                   после пересоздания сцены планеты окажутся на слотах друг
                   друга, а FLIP-сдвиг в animate() плавно перелетит их туда.
                   Экранные позиции (x/y) остаются при своих сайтах — из них
                   считается старт перелёта */
                const sb = dropTargetPlanet.key ? _orbit3DState.get(dropTargetPlanet.key) : null;
                if (sa && sb) {
                  const t = { angle: sa.angle, orbitIdx: sa.orbitIdx };
                  sa.angle = sb.angle; sa.orbitIdx = sb.orbitIdx;
                  sb.angle = t.angle; sb.orbitIdx = t.orbitIdx;
                }
                const moved = sites.splice(fromIdx, 1).at(0);
                sites.splice(toIdx, 0, moved);
                }
                draggedPlanet = null;
                dropTargetPlanet = null;
                saveSites();
              } else {
                /* Без цели: планета просто вернулась на орбиту —
                   перелёт из точки отпускания, без рывка */
                const backX = (planetObj.dragX || 0) - (planetObj.lastX || 0);
                const backY = (planetObj.dragY || 0) - (planetObj.lastY || 0);
                if (Math.hypot(backX, backY) > 1.5) {
                  planetObj.flip = { dx: backX, dy: backY, t: 0 };
                }
              }
              draggedPlanet = null;
              dropTargetPlanet = null;
              orbitState.isPaused = false;
              allPaused = false;

              /* Клик после перетаскивания не должен открывать сайт.
                 Таймаут 50мс: после обмена элемент пересоздаётся и
                 клик может так и не прийти — без автоудаления
                 подавитель «съел» бы следующий, несвязанный клик
                 пользователя («нажатие не срабатывает, нужно ещё одно») */
              const preventClick = (ce) => {
                ce.preventDefault();
                ce.stopPropagation();
              };
              window.addEventListener("click", preventClick, { capture: true, once: true });
              setTimeout(() => window.removeEventListener("click", preventClick, { capture: true }), 50);
            }
          }

          /* pointercancel: браузер забрал указатель (старт нативного
             перетаскивания, потеря фокуса, жест ОС). Без этой очистки
             pointerup не приходил бы: allPaused оставался быtrue,
             слушатели накапливались, а обмен «не срабатывал» —
             приходилось отпускать и нажимать заново. Здесь — аккуратный
             возврат без обмена. */
          function onCancel() {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            document.body.classList.remove("is-dragging");
            if (isDragging) {
              activePlanets.forEach(o => { o.el.style.outline = ""; });
              const backX = (planetObj.dragX || 0) - (planetObj.lastX || 0);
              const backY = (planetObj.dragY || 0) - (planetObj.lastY || 0);
              if (Math.hypot(backX, backY) > 1.5) {
                planetObj.flip = { dx: backX, dy: backY, t: 0 };
              }
              draggedPlanet = null;
              dropTargetPlanet = null;
              orbitState.isPaused = false;
              allPaused = false;
              const preventClick = (ce) => {
                ce.preventDefault();
                ce.stopPropagation();
              };
              window.addEventListener("click", preventClick, { capture: true, once: true });
              setTimeout(() => window.removeEventListener("click", preventClick, { capture: true }), 50);
            }
          }

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onCancel);
        });
      }

      activePlanets.push(planetObj);
      ringObjs.push(planetObj);
    });

    /* Анти-наложение: при добавлении/удалении сайта свежий угол может
       совпасть с сохранённым — планеты садятся друг на друга. Раньше здесь
       был «толкающий» проход по кругу: он сходил впритык и при некоторых
       входах оставлял зазоры меньше минимума (0.13 рад вместо 0.38).
       Теперь — перераспределение зазоров: сумма зазоров круга всегда 2π,
       а требование n·minGap ≤ 2π выполняется по построению minGap, поэтому
       дефицит любого зазора всегда покрывается излишком соседнего.
       Позиция якоря (первой планеты) не меняется — минимальное вмешательство. */
    if (ringObjs.length > 1) {
      ringObjs.forEach((o, oi) => {
        o.angle = Number.isFinite(o.angle) ? ((o.angle % TAU) + TAU) % TAU
                                           : (oi / ringObjs.length) * TAU;
      });
      ringObjs.sort((a, b) => a.angle - b.angle);
      const n = ringObjs.length;
      const minGap = Math.min(0.9, (TAU / n) * 0.6);
      const gaps = [];
      for (let i = 0; i < n; i++) {
        let g = ringObjs[(i + 1) % n].angle - ringObjs[i].angle;
        if (g < 0) g += TAU;
        gaps.push(g);
      }
      for (let iter = 0; iter < n * 2; iter++) {
        const vi = gaps.findIndex(g => g < minGap - 1e-9);
        if (vi === -1) break;
        const deficit = minGap - gaps[vi];
        let si = -1, surp = 0;
        for (let j = 0; j < n; j++) {
          if (j === vi) continue;
          const s = gaps[j] - minGap;
          if (s > surp) { surp = s; si = j; }
        }
        if (si === -1 || surp <= 1e-9) break; // недостижимо — не бывает при minGap ≤ 2π/n
        const take = Math.min(deficit, surp);
        gaps[vi] += take;
        gaps[si] -= take;
      }
      for (let i = 1; i < n; i++) ringObjs[i].angle = ringObjs[i - 1].angle + gaps[i - 1];
      /* Страховка (числовой шум): если зазор всё же меньше минимума —
         равномерная расстановка по кругу */
      let worst = Infinity;
      for (let i = 0; i < n; i++) {
        let g = ringObjs[(i + 1) % n].angle - ringObjs[i].angle;
        if (g < 0) g += TAU;
        worst = Math.min(worst, g);
      }
      if (worst < minGap - 1e-6) {
        ringObjs.forEach((o, i) => { o.angle = (ringObjs[0].angle + i * (TAU / n)) % TAU; });
      }
      ringObjs.forEach(o => { o.angle = ((o.angle % TAU) + TAU) % TAU; });
    }

    /* Финальные углы кольца — в общий список для проверки свежих
       углов следующих колец */
    ringObjs.forEach(o => placedAngles.push(o.angle));

    cursor += capacity;
    orbitIdx++;
  }

  const maxRadius = orbitConfigs[Math.min(orbitIdx - 1, orbitConfigs.length - 1)].radius;
  const sceneH = Math.max(340, Math.round(maxRadius * 1.15 + 150));
  scene.style.height = sceneH + "px";

  grid.appendChild(scene);
  snapToInt(scene);
  snapSpaceCenter();

  /* Состояние удалённых сайтов не держим — Map не должна расти бесконечно */
  const liveKeys = new Set(allElements.map(el => el.dataset.key).filter(Boolean));
  for (const k of Array.from(_orbit3DState.keys())) {
    if (!liveKeys.has(k)) _orbit3DState.delete(k);
  }

  // Анимационный цикл
  let lastT = 0;
  function animate(now) {
    /* dt — в миллисекундах, зажат сверху 500 мс: при троттлинге rAF
       (фоновая/закрытая оконная страница, кадры раз в 0.5–1 с) орбиты
       всё равно движутся в реальном времени, а не «ползут» в 10 раз
       медленнее и не застывают на старых углах */
    const dt = lastT && now ? Math.min(500, now - lastT) : 16;
    if (now) lastT = now;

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
        /* Позиция под курсором — старт перелёта после пересоздания сцены */
        if (p.key) _orbit3DState.set(p.key, { angle: p.angle, orbitIdx: p.orbitIdx, x: p.dragX || 0, y: p.dragY || 0 });
        return;
      }

      // Двигаем планету, если её орбита не на паузе (наведение) и не
      // идёт перетаскивание (тогда стоят все орбиты разом)
      if (!allPaused && !p.orbitState.isPaused) {
        /* speed задан в радианах за кадр при 60 Гц — масштабируем по dt,
           чтобы на 120 Гц орбиты не летели вдвое быстрее */
        p.angle += p.speed * (dt / 16.667);
      }

      const cosX = Math.cos(p.radX);
      const sinX = Math.sin(p.radX);
      const cosY = Math.cos(p.radY);
      const sinY = Math.sin(p.radY);

      const x0 = Math.cos(p.angle) * p.radius;
      const y0 = Math.sin(p.angle) * p.radius;

      const y1 = y0 * cosX;
      const z1 = y0 * sinX;

      const x2 = x0 * cosY + z1 * sinY;
      const z2 = -x0 * sinY + z1 * cosY;

      const perspScale = Math.min(1.15, perspective / (perspective - z2));
      const screenX = x2 * perspScale;
      const screenY = y1 * perspScale;

      p.depth = perspScale;

      /* FLIP-перелёт: первый кадр после пересоздания сцены совпадает с
         тем, где планета была до перерисовки (перестановка на чужую
         орбиту, другой порядок, другое окно), — и она плавно приезжает
         на новое место, а не «прыгает». Порог 1.5→4px отсекает обычное
         орбитальное смещение за кадр, чтобы ложных перелётов не было. */
      let fx = 0, fy = 0;
      if (p.savedX != null) {
        const dx0 = p.savedX - screenX;
        const dy0 = p.savedY - screenY;
        if (Math.hypot(dx0, dy0) > 4) p.flip = { dx: dx0, dy: dy0, t: 0 };
        p.savedX = p.savedY = null;
      }
      if (p.flip) {
        /* Зажим прироста времени: при троттлинге rAF (кадры раз в
           0.5 с) полный dt мгновенно добивал перелёт до конца —
           планета «прыгала» в случайную точку вместо полёта */
        p.flip.t += Math.min(dt, 250);
        const u = Math.min(1, p.flip.t / 380);
        const ease = 1 - Math.pow(1 - u, 3);
        fx = p.flip.dx * (1 - ease);
        fy = p.flip.dy * (1 - ease);
        if (u >= 1) p.flip = null;
      }

      /* Экранные координаты — ВИЗУАЛЬНАЯ позиция (с учётом перелёта):
         по ним определяется цель обмена при перетаскивании. Пока планета
         в полёте после пересоздания сцены, «сырой» орбитальный слот
         отличается от того, что видно, — и захват цели промахивался */
      p.lastX = screenX + fx;
      p.lastY = screenY + fy;

      p.el.style.transform =
        `translate(calc(-50% + ${(screenX + fx).toFixed(1)}px), calc(-50% + ${(screenY + fy).toFixed(1)}px)) scale(${k.toFixed(4)})`;

      if (isHovered) {
        p.el.style.zIndex = "60";
      } else {
        /* Кольца орбит лежат на z-index 1 и в плоском контексте сцены
           всегда рисуются ПОД планетами — линия орбиты больше не
           просвечивает сквозь плитки спереди */
        p.el.style.zIndex = String(Math.max(2, Math.round(30 + z2 / 10)));
      }

      if (p.key) _orbit3DState.set(p.key, { angle: p.angle, orbitIdx: p.orbitIdx, x: screenX + fx, y: screenY + fy });

      /* Подсказка с названием — под плиткой, в координатах сцены */
      if (hintFor === p) {
        hint.style.left = Math.round(spaceCx + screenX + fx) + "px";
        hint.style.top = Math.round(spaceCy + screenY + fy + curSize / 2 + 8) + "px";
      }
    });

    /* Перелёт Солнца: возврат в центр после броска «мимо» или прилёт
       из орбиты, когда планета заняла центр. dx/dy тают до нуля —
       тот же ease, что у планет */
    if (centerFlip) {
      centerFlip.t += Math.min(dt, 250);
      const u = Math.min(1, centerFlip.t / 380);
      const ease = 1 - Math.pow(1 - u, 3);
      const fx = centerFlip.dx * (1 - ease);
      const fy = centerFlip.dy * (1 - ease);
      centerEl.style.transform =
        `translate(calc(-50% + ${fx.toFixed(1)}px), calc(-50% + ${fy.toFixed(1)}px))`;
      if (u >= 1) {
        centerFlip = null;
        centerEl.style.transform = "";
      }
    }

    orbit3DAnimationId = requestAnimationFrame(animate);
  }

  animate();
}

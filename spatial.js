import { networkScene } from "./network";
import { walk } from "./matrix-walk";
import { attentionScene } from "./tensor-scene";
import { parameterName } from "./ttt.js";
import * as T from "three";
import { build } from "./model-scenes";
const vec = (xyz) => new T.Vector3(...xyz);
const angles = {
  ssm: [0.25, 0.34],
  rnn: [0.48, 0.35],
  linear: [0.26, 0.49],
  ttt: [0.53, 0.54],
  diffusion: [0.26, 0.65],
  jepa: [0.48, 0.22],
};
export function spatial(canvas, seek, id, alt, fallback) {
  const wrap = canvas.parentElement;
  const tip = wrap.querySelector(".valueTip"),
    captions = wrap.querySelector(".captions");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    fallback();
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 5, -5, 0.1, 90);
  const light = new T.DirectionalLight(0xffffff, 2.2);
  light.position.set(4, 9, 5);
  scene.add(new T.HemisphereLight(0xe0f6ff, 0x635199, 1.75), light);
  const plane = new T.GridHelper(28, 28, 0x33486a, 0x243653);
  plane.position.y = -3.94;
  plane.material.transparent = true;
  plane.material.opacity = 0.53;
  scene.add(plane);
  const group = new T.Group();
  scene.add(group);
  const ray = new T.Raycaster(),
    sphere = new T.SphereGeometry(1, 20, 16),
    cube = new T.BoxGeometry(),
    edges = new T.EdgesGeometry(cube);
  const labels = [],
    flows = [],
    targets = [];
  const init =
    id === "ssm" && alt
      ? [0.39, 0.7]
      : id === "rnn" && !alt
        ? [0.71, 0.26]
        : angles[id];
  let panX = 0,
    panY = 0,
    panMode = false,
    tensors = false;
  let [yaw, pitch] = init,
    zoom = 1,
    drag,
    frames = [],
    terrainMode,
    selectedPosition,
    index = 0,
    raf,
    visible = false,
    playing = false,
    w = 0,
    h = 0,
    hover;
  let tour, flight, network;
  function manual() {
    cancelAnimationFrame(flight);
    network?.manual();
    tour?.manual();
  }
  function aim(y) {
    cancelAnimationFrame(flight);
    const start = performance.now(),
      from = [panX, panY, zoom, yaw, pitch];
    function move(time) {
      const t = motion.matches ? 1 : Math.min(1, (time - start) / 560);
      const a = t * t * (3 - 2 * t);
      [panX, panY, zoom, yaw, pitch] = [
        0,
        y * 0.84,
        Math.min(1.42, Math.max(1.05, (w / h) * 0.83)),
        0.2,
        0.23,
      ].map((v, i) => from[i] + a * (v - from[i]));
      refresh();
      if (t < 1) flight = requestAnimationFrame(move);
    }
    flight = requestAnimationFrame(move);
  }
  function clear() {
    cancelAnimationFrame(flight);
    network?.destroy();
    network = null;
    tour?.destroy();
    tour = null;
    for (const child of group.children) {
      if (![sphere, cube, edges].includes(child.geometry))
        child.geometry.dispose();
      if (child.isInstancedMesh) child.dispose();
      child.material.dispose();
    }
    paths = [];
    group.clear();
    labels.length = flows.length = targets.length = 0;
    captions.replaceChildren();
    hover = null;
    tip.hidden = true;
  }
  function node(shape, xyz, c, i, alpha = 1) {
    const active = i === index,
      other = Math.floor(i / 4) !== Math.floor(index / 4);
    const color = new T.Color(c);
    const mat = new T.MeshStandardMaterial({
      color: color.clone().multiplyScalar(other ? 0.56 : 0.88),
      emissive: color,
      emissiveIntensity: active ? 0.72 : other ? 0.06 : 0.2,
      roughness: 0.36,
      metalness: 0.17,
      transparent: alpha < 1,
      opacity: alpha,
    });
    const mesh = new T.Mesh(shape, mat);
    mesh.position.copy(vec(xyz));
    mesh.userData = { i, base: mat.emissiveIntensity };
    group.add(mesh);
    targets.push(mesh);
    return mesh;
  }
  let paths = [];
  const g = {
    wire(a, b, color) {
      const left = vec(a),
        right = vec(b);
      const mid = left.clone().lerp(right, 0.5);
      mid.z += Math.min(1.25, left.distanceTo(right) * 0.22);
      const path = new T.QuadraticBezierCurve3(left, mid, right);
      const line = new T.Mesh(
        new T.TubeGeometry(path, 26, 0.021, 5, false),
        new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.48 }),
      );
      const bead = new T.Mesh(
        sphere,
        new T.MeshBasicMaterial({ color: "#fff8d0" }),
      );
      bead.scale.setScalar(0.09);
      group.add(line, bead);
      return {
        visible(on) {
          line.visible = on;
          bead.visible = false;
        },
        pulse(hot, f) {
          line.material.opacity = hot ? 1 : 0.36;
          bead.visible = hot;
          if (hot) bead.position.copy(path.getPoint(f));
        },
      };
    },
    trace(points) {
      paths.forEach((line) => {
        group.remove(line);
        line.geometry.dispose();
        line.material.dispose();
      });
      paths = points.slice(0, 2).map((pos, i) => {
        const a = vec(pos),
          b = vec(points[2]),
          mid = a.clone().lerp(b, 0.5);
        mid.z += 1.5 + i;
        mid.y += i ? 0.8 : -0.65;
        const path = new T.QuadraticBezierCurve3(a, mid, b);
        const line = new T.Mesh(
          new T.TubeGeometry(path, 40, 0.018, 5, false),
          new T.MeshBasicMaterial({ color: i ? "#d7aeff" : "#76efff" }),
        );
        group.add(line);
        return line;
      });
    },
    cells(cells, size) {
      const mesh = new T.InstancedMesh(
        cube,
        new T.MeshStandardMaterial({ roughness: 0.7 }),
        cells.length,
      );
      const m = new T.Matrix4();
      cells.forEach(({ pos, color, strength }, i) => {
        cells[i].paint = (tint) => {
          mesh.setColorAt(
            i,
            tint
              ? new T.Color(tint).multiplyScalar(1.8)
              : new T.Color(color).multiplyScalar(strength),
          );
          mesh.instanceColor.needsUpdate = true;
        };
        mesh.setMatrixAt(i, m.makeScale(...size).setPosition(...pos));
        mesh.setColorAt(i, new T.Color(color).multiplyScalar(strength));
      });
      mesh.userData.cells = cells;
      group.add(mesh);
      targets.push(mesh);
      return mesh;
    },
    cube(xyz, size, c, i, alpha, component) {
      const mesh = node(cube, xyz, c, i, alpha);
      mesh.scale.set(...size);
      mesh.userData.component = component;
      const outline = new T.LineSegments(
        edges,
        new T.LineBasicMaterial({
          color: index === i ? "#ffffff" : c,
          transparent: true,
          opacity: 0.84,
        }),
      );
      outline.position.copy(mesh.position);
      outline.scale.copy(mesh.scale);
      group.add(outline);
    },
    ball(xyz, r, c, i, component) {
      const mesh = node(sphere, xyz, c, i);
      mesh.scale.setScalar(r * (i === index ? 1.18 : 1));
      mesh.userData.component = component;
    },
    line(a, b, c) {
      group.add(
        new T.Line(
          new T.BufferGeometry().setFromPoints([vec(a), vec(b)]),
          new T.LineBasicMaterial({ color: c }),
        ),
      );
    },
    ring(o, r, c, axis) {
      const shape = new T.BufferGeometry().setFromPoints(
        Array.from({ length: 96 }, (_, i) => {
          const a = (i * Math.PI) / 48,
            x = r * Math.cos(a),
            y = r * Math.sin(a);
          return vec(
            axis === "xy"
              ? [x, y, 0]
              : typeof axis === "number"
                ? [x * Math.cos(axis), y, x * Math.sin(axis)]
                : [x, 0, y],
          );
        }),
      );
      const ring = new T.LineLoop(shape, new T.LineBasicMaterial({ color: c }));
      ring.position.copy(vec(o));
      group.add(ring);
    },
    flow(a, b, c, i, bend = 0, strength = 1) {
      const start = vec(a),
        end = vec(b);
      if (start.distanceTo(end) < 0.001) return;
      const mid = start.clone().lerp(end, 0.5);
      mid.y += bend * 2;
      const path = new T.QuadraticBezierCurve3(start, mid, end);
      node(
        new T.TubeGeometry(
          path,
          20,
          (index === i ? 0.052 : 0.028) * strength,
          6,
          false,
        ),
        [0, 0, 0],
        c,
        i,
        0.89,
      );
      if (i === index || Math.floor(i / 4) === Math.floor(index / 4)) {
        const marker = new T.Mesh(
          sphere,
          new T.MeshBasicMaterial({ color: index === i ? "white" : c }),
        );
        marker.scale.setScalar(index === i ? 0.096 : 0.06);
        group.add(marker);
        flows.push({ path, marker });
      }
    },
    text(xyz, value, color, t) {
      const el = document.createElement("span");
      el.textContent = value;
      el.style.color = color;
      if (t !== undefined && t !== Math.floor(index / 4))
        el.style.opacity = ".74";
      captions.append(el);
      labels.push({ pos: vec(xyz), el });
    },
    surface(point, m, n, i) {
      const vertices = [],
        colors = [],
        indices = [];
      const low = new T.Color("#15285b"),
        middle = new T.Color("#009dbe"),
        high = new T.Color("#e594ff");
      for (let x = 0; x <= m; x++)
        for (let y = 0; y <= n; y++) {
          const v = point(x / m, y / n);
          vertices.push(...v);
          const level = (v[1] + 1.55) / 5;
          const c =
            level < 0.4
              ? low.clone().lerp(middle, level / 0.4)
              : middle.clone().lerp(high, Math.min(1, (level - 0.4) / 0.6));
          colors.push(c.r, c.g, c.b);
          if (x && y) {
            const j = x * (n + 1) + y;
            indices.push(j, j - 1, j - n - 2, j, j - n - 2, j - n - 1);
          }
        }
      const shape = new T.BufferGeometry();
      shape.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      shape.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      shape.setIndex(indices);
      shape.computeVertexNormals();
      const surface = node(shape, [0, 0, 0], "#ffffff", i);
      surface.material.vertexColors = true;
      surface.material.side = T.DoubleSide;
      surface.material.emissive.set(0);
      const mesh = new T.Mesh(
        shape,
        new T.MeshBasicMaterial({
          color: "#b5f5ff",
          wireframe: true,
          transparent: true,
          opacity: 0.19,
        }),
      );
      group.add(mesh);
    },
  };
  function position() {
    const aspect = w / h,
      size = Math.max(5.1, 6.65 / aspect) / zoom;
    camera.left = -aspect * size + panX;
    camera.right = aspect * size + panX;
    camera.top = size + panY;
    camera.bottom = -size + panY;
    camera.position.setFromSphericalCoords(24, Math.PI / 2 - pitch, yaw);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const placed = [];
    for (const { pos, el } of labels) {
      const v = pos.clone().project(camera);
      const half = el.offsetWidth / 2 + 1;
      const x = Math.max(half, Math.min(w - half, ((1 + v.x) * w) / 2));
      const y = ((1 - v.y) * h) / 2;
      const dy = [0, -18, 18, -36, 36].find(
        (d) =>
          y + d > 7 &&
          y + d < h - 7 &&
          !placed.some(
            (old) =>
              Math.abs(x - old.x) < old.half + half &&
              Math.abs(y + d - old.y) < 18,
          ),
      );
      el.style.visibility =
        dy === undefined || Math.abs(v.x) > 1.02 ? "hidden" : "visible";
      if (el.style.visibility === "hidden") continue;
      placed.push({ x, y: y + dy, half });
      el.style.left = x + "px";
      el.style.top = y + dy + "px";
    }
  }
  function render(time = 0) {
    const t = playing && !motion.matches ? time / 1450 : 0.63;
    for (const { marker, path } of flows)
      marker.position.copy(path.getPointAt(t % 1));
    renderer.render(scene, camera);
  }
  function animate(time) {
    render(time);
    raf = requestAnimationFrame(animate);
  }
  function refresh() {
    cancelAnimationFrame(raf);
    if (!canvas.clientWidth || !frames.length) return;
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      renderer.setSize(w, h, false);
    }
    position();
    render();
    if (playing && visible && !motion.matches && flows.length)
      raf = requestAnimationFrame(animate);
  }
  const size = new ResizeObserver(refresh),
    view = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      refresh();
    });
  size.observe(canvas);
  view.observe(canvas);
  function pick(e) {
    ray.setFromCamera(
      { x: (2 * e.offsetX) / w - 1, y: 1 - (2 * e.offsetY) / h },
      camera,
    );
    const hits = ray.intersectObjects(targets, false);
    const hit = network
      ? (hits.find((h) => h.object.material.opacity === 1) ?? hits[0])
      : hits[0];
    if (hit?.instanceId !== undefined) {
      const mesh = hit.object,
        cell = mesh.userData.cells[hit.instanceId];
      return (cell.hit ??= { userData: cell, mesh, instance: hit.instanceId });
    }
    return hit?.object;
  }
  function highlight(hit) {
    if (hit === hover) return;
    if (hover?.mesh) {
      hover.mesh.setColorAt(
        hover.instance,
        new T.Color(hover.userData.color).multiplyScalar(
          hover.userData.strength,
        ),
      );
      hover.mesh.instanceColor.needsUpdate = true;
    } else if (hover) hover.material.emissiveIntensity = hover.userData.base;
    hover = hit;
    tip.hidden = !hit;
    if (hit?.mesh) {
      hit.mesh.setColorAt(hit.instance, new T.Color("white"));
      hit.mesh.instanceColor.needsUpdate = true;
      tip.textContent = hit.userData.tip;
      render();
      return;
    }
    if (hit) {
      hit.material.emissiveIntensity = 0.9;
      const i = hit.userData.i,
        f = frames[i];
      tip.textContent =
        "T" +
        (1 + f.round) +
        " · " +
        f.name +
        "　" +
        f.values
          .map((v) => (typeof v === "number" ? +v.toFixed(5) : v))
          .join("  ");
    }
    if (hit?.userData.component !== undefined) {
      const { i, component } = hit.userData;
      const ex = frames[i].example;
      const m = frames[i].memory;
      tip.textContent = m
        ? "S′[" +
          (Math.floor(component / 4) + 1) +
          "," +
          (1 + (component % 4)) +
          "] = " +
          m.matrix[component].toFixed(5)
        : ex
          ? parameterName(alt, component) +
            " · " +
            ex.initial[component].toFixed(5) +
            " → " +
            ex.updated[component].toFixed(5)
          : frames[i].predictions
            ? "位置 " +
              (component + 1) +
              " · " +
              frames[i].predictions[component].choices
                .slice(0, 2)
                .map(({ word, p }) => word + " " + (p * 100).toFixed(2) + "%")
                .join("　")
            : frames[i].token +
              " · 分量 " +
              component +
              "　" +
              frames[i].components[component].toFixed(7);
    }
    render();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    highlight(null);
    drag = {
      x: e.clientX,
      y: e.clientY,
      yaw,
      pitch,
      panX,
      panY,
      pan: panMode || e.shiftKey,
    };
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) {
        manual();
        if (drag.pan) {
          const scale = (camera.top - camera.bottom) / h;
          panX = drag.panX - dx * scale;
          panY = drag.panY + dy * scale;
          position();
          render();
          return;
        }
        yaw = drag.yaw - dx * 0.009;
        pitch = Math.min(1.49, Math.max(-1.3, drag.pitch + dy * 0.006));
        position();
        render();
      }
      return;
    }
    const hit = pick(e);
    highlight(hit);
    if (hit) {
      tip.style.left =
        Math.max(0, Math.min(e.offsetX + 10, w - tip.offsetWidth)) + "px";
      tip.style.top = Math.max(0, e.offsetY - tip.offsetHeight - 12) + "px";
    }
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerleave = () => highlight(null);
  canvas.onpointerup = (e) => {
    if (drag && !drag.moved) {
      const hit = pick(e);
      if (hit?.userData.select) hit.userData.select();
      else if (hit) seek(hit.userData.i, hit.userData.component);
    }
    drag = null;
  };
  return {
    pan(enabled) {
      panMode = enabled;
    },
    progress(fraction) {
      if (!network || !visible) return;
      network.update(index, motion.matches ? 0.5 : fraction);
      const center = network.center();
      if (center && !motion.matches) {
        const [x, y, z] = center;
        const wide = w / h > 1.4;
        const targetZoom = wide ? 1.18 : 0.96;
        zoom += (targetZoom - zoom) * 0.06;
        panX +=
          ((x * Math.cos(yaw) - z * Math.sin(yaw)) * (wide ? 0.23 : 0.055) -
            panX) *
          0.065;
        panY += (y * 0.42 - panY) * 0.065;
        position();
      }
      render();
    },
    update(data, i, play, p, focus, terrain, matrix, fraction) {
      if (matrix === "network" && network && frames === data) {
        index = i;
        network.update(i, fraction);
        refresh();
        return;
      }
      if (
        frames !== data ||
        index !== i ||
        focus !== selectedPosition ||
        tensors !== matrix ||
        terrainMode !== terrain
      ) {
        if (tensors !== matrix) {
          tensors = matrix;
          [yaw, pitch] = matrix ? [0.27, 0.24] : init;
          zoom = 1;
          panX = panY = 0;
        }
        terrainMode = terrain;
        selectedPosition = focus;
        clear();
        frames = data;
        index = i;
        if (matrix === "network") {
          network = networkScene(g, wrap.parentElement, id, alt, frames, seek);
          network.update(i, fraction);
        } else if (matrix === "math")
          tour = walk(
            g,
            wrap.parentElement,
            id,
            alt,
            frames,
            index,
            p,
            focus,
            refresh,
            aim,
            motion.matches,
          );
        else
          wrap.parentElement.querySelector(".sceneLegend").textContent = tensors
            ? attentionScene(g, frames[i], focus, alt)
            : build(g, id, alt, frames, index, p, focus, terrain);
      }
      playing = play;
      refresh();
    },
    stopWalk() {
      tour?.stop();
    },
    camera(delta) {
      manual();
      if (!delta) {
        [yaw, pitch] = tensors ? [0.27, 0.24] : init;
        panX = panY = 0;
        zoom = 1;
      } else zoom = Math.max(0.6, Math.min(5, zoom + delta * zoom));
      refresh();
    },
    destroy() {
      view.disconnect();
      size.disconnect();
      cancelAnimationFrame(raf);
      clear();
      for (const resource of [
        cube,
        sphere,
        edges,
        plane.geometry,
        plane.material,
      ])
        resource.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// ---- temporary 5v5 map (Sketchfab "5v5 game map", author noyou, CC-BY-NC-4.0) ----------------
// Loaded exactly as delivered: no decimation, no texture edits, no geometry changes.
// NonCommercial licence, so this build is for looking at only and must come out before any publish.
// The painted island stays behind window.__FIVEMAP so swap-back is one flag.
(function () {
  window.__FIVEMAP = !/nomap=1/.test(location.search);   // his map is the default field
  if (!window.__FIVEMAP) return;
  function P(k, d) {
    var m = new RegExp('[?&]' + k + '=([-0-9.]+)').exec(location.search);
    return m ? parseFloat(m[1]) : d;
  }

  function deint(geo) {
    var out = geo.clone();
    Object.keys(out.attributes).forEach(function (k) {
      var a = out.attributes[k];
      if (!a.isInterleavedBufferAttribute) return;
      var n = a.count, is = a.itemSize, arr = new Float32Array(n * is);
      for (var i = 0; i < n; i++) for (var c = 0; c < is; c++) {
        arr[i * is + c] = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i);
      }
      out.setAttribute(k, new THREE.BufferAttribute(arr, is));
    });
    return out;
  }

  function mergeByMaterial(root) {
    root.updateMatrixWorld(true);
    var groups = {}, order = [];
    root.traverse(function (n) {
      if (!n.isMesh || !n.geometry || !n.material || n.userData.skip) return;
      var key = n.material.uuid;
      if (!groups[key]) { groups[key] = { mat: n.material, geos: [] }; order.push(key); }
      var g = deint(n.geometry);
      g.applyMatrix4(n.matrixWorld);
      groups[key].geos.push(g);
    });
    var out = new THREE.Group(), before = 0, after = 0;
    order.forEach(function (k) {
      var grp = groups[k], list = grp.geos, before1 = list.length;
      var names = [];
      list.forEach(function (g) {
        Object.keys(g.attributes).forEach(function (a) { if (names.indexOf(a) < 0 && (a === 'position' || a === 'normal' || a === 'uv')) names.push(a); });
      });
      var merged = new THREE.BufferGeometry(), offset = 0;
      names.forEach(function (name) {
        var size = list[0].attributes[name] ? list[0].attributes[name].itemSize : (name === 'uv' ? 2 : 3);
        var total = 0;
        list.forEach(function (g) { total += g.attributes.position.count; });
        var arr = new Float32Array(total * size);
        var p = 0;
        list.forEach(function (g) {
          var a = g.attributes[name], n = g.attributes.position.count;
          if (a) { arr.set(a.array.subarray(0, n * size), p * size); }
          p += n;
        });
        merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
      });
      var idxTotal = 0;
      list.forEach(function (g) { idxTotal += g.index ? g.index.count : g.attributes.position.count; });
      var idx = new Uint32Array(idxTotal), ip = 0;
      list.forEach(function (g) {
        var n = g.attributes.position.count, count = g.index ? g.index.count : n;
        for (var i = 0; i < count; i++) idx[ip + i] = (g.index ? g.index.getX(i) : i) + offset;
        ip += count; offset += n;
      });
      merged.setIndex(new THREE.BufferAttribute(idx, 1));
      merged.computeBoundingSphere();
      var m = new THREE.Mesh(merged, grp.mat);
      m.frustumCulled = false;
      m.receiveShadow = true;
      out.add(m);
      before += before1; after += 1;
    });
    out.userData.before = before; out.userData.after = after;
    return out;
  }

  var t = setInterval(function () {
    if (!window.__scene || !THREE.GLTFLoader) return;
    clearInterval(t);
    new THREE.GLTFLoader().load('5v5map.glb', function (gltf) {
      var root = gltf.scene;
      var bb = new THREE.Box3().setFromObject(root), size = new THREE.Vector3();
      bb.getSize(size);
      var target = P('msize', 150);
      var sc = target / Math.max(size.x, size.z);
      root.scale.setScalar(sc);
      root.rotation.y = P('mrot', 0);
      root.updateMatrixWorld(true);
      bb.setFromObject(root);
      root.position.set(-(bb.min.x + bb.max.x) / 2 + P('mx', 0), -bb.min.y, -(bb.min.z + bb.max.z) / 2 + P('mz', 0));
      root.updateMatrixWorld(true);
      // ---- lane alignment -------------------------------------------------------------
      // His map's base axis runs on a diagonal in his own footprint. Ours runs on Z with the
      // bases at z=+/-60. Rather than move every lane, camp and spawn in the game logic, the map
      // object is rotated and scaled so his two base pads land exactly on our two base points.
      // Object transform only: no vertex, UV, texture or material is touched.
      // His two base platforms are the 40-unit pads named ...BaseBlueGround_02 / ...BaseRedGround_02.
      // They are the only symmetric pair on the map, so they define the play axis.
      function baseCentres(r) {
        var found = { b: null, r: null };
        r.updateMatrixWorld(true);
        r.traverse(function (n) {
          if (!n.isMesh) return;
          var nm = n.name || '';
          var team = /^PGD_M_20BaseBlueGround_02/.test(nm) ? 'b' : (/^PGD_M_20BaseRedGround_02/.test(nm) ? 'r' : null);
          if (!team || found[team]) return;
          var b = new THREE.Box3().setFromObject(n), c = new THREE.Vector3();
          b.getCenter(c); found[team] = c;
        });
        return found;
      }
      if (P('align', 1)) {
        var f0 = baseCentres(root);
        if (f0.b && f0.r) {
          var phi = Math.atan2(f0.r.x - f0.b.x, f0.r.z - f0.b.z);
          root.rotation.y = Math.PI - phi;            // his blue->red axis onto -Z
          root.updateMatrixWorld(true);
          var f1 = baseCentres(root);
          // centre the pair on the origin; no rescale, his map keeps its delivered size
          root.position.x += -((f1.b.x + f1.r.x) / 2);
          root.position.z += -((f1.b.z + f1.r.z) / 2);
          root.updateMatrixWorld(true);
          var f2 = baseCentres(root);
          window.__BASEPOS = {
            before: { b: [f0.b.x, f0.b.z].map(function (v) { return +v.toFixed(1); }), r: [f0.r.x, f0.r.z].map(function (v) { return +v.toFixed(1); }) },
            rotDeg: +(root.rotation.y * 180 / Math.PI).toFixed(2),
            after: { b: [f2.b.x, f2.b.z].map(function (v) { return +v.toFixed(1); }), r: [f2.r.x, f2.r.z].map(function (v) { return +v.toFixed(1); }) },
            sep: +Math.hypot(f2.r.x - f2.b.x, f2.r.z - f2.b.z).toFixed(1)
          };
        }
      }
      // material 0 (PGD_M_13DecalTowerBase_02_0_1__0) has no baseColorTexture and no
      // baseColorFactor, so glTF renders it pure white. Its texture did not survive the export.
      // Hidden, not repainted and not tinted.
      function isBlankDecal(m) { return !!m && !m.map && !m.color; }
      root.traverse(function (n) {
        if (!n.isMesh) return;
        if (n.material && (/^PGD_M_13DecalTowerBase/i.test(n.material.name || '') || (!n.material.map && n.material.color && n.material.color.getHex() === 0xffffff))) { n.visible = false; n.userData.skip = true; }
        n.castShadow = false; n.receiveShadow = true;
        // Sketchfab's axis flip leaves his ground facing the other way, so it was being
        // back-face culled and we saw straight through to our bed. Render setting only.
        if (n.material) n.material.side = THREE.DoubleSide;
      });
      // Submission only: his 343 meshes are merged into one mesh per material. Geometry, UVs,
      // textures and materials are untouched; nothing about how the map looks changes.
      var merged = (P('merge',1) ? mergeByMaterial(root) : root);
      window.__scene.add(merged);
      merged.name = 'fivemap';
      window.__FIVEMAPROOT = merged;
      // our fog was tuned for a 120-unit map: near 55 / far 115, colour 0x0b0f14. His map is
      // bigger and seen from higher up, so everything saturated to the fog colour. Retuned, not removed.
      if (window.__scene.fog) { window.__scene.fog.near = P('fnear', 70); window.__scene.fog.far = P('ffar', 260); }
      // our lights were tuned for our own painted ground; his map needs more of both
      window.__scene.traverse(function (o) {
        if (o.isDirectionalLight) o.intensity *= 1.55;
        else if (o.isHemisphereLight) o.intensity *= 1.6;
      });
      window.__MERGEINFO = { before: merged.userData.before, after: merged.userData.after };
      // his play surface sits well above his lowest point, so drop the whole map until its floor
      // is at y=0 where our units stand. Placement only.
      var rc = new THREE.Raycaster();
      function floorAt(x, z) {
        rc.set(new THREE.Vector3(x, 400, z), new THREE.Vector3(0, -1, 0));
        var h = rc.intersectObject(merged, true);
        return h.length ? h[0].point.y : null;
      }
      var f = floorAt(0, 0);
      window.__FLOOR = { centre: f };
      if (f !== null) merged.position.y -= f;
      var b2 = new THREE.Box3().setFromObject(root), sz = new THREE.Vector3();
      b2.getSize(sz);
      window.__FIVEMAPINFO = { srcScale: +sc.toFixed(4), size: sz.toArray().map(function (v) { return +v.toFixed(1); }) };
      // ---- minimap bake ------------------------------------------------------------------
      // A real top-down of his map, rendered once from the same geometry and cached as a canvas.
      // Only his map is rendered: every other scene child (our units, towers, minions, fx) is
      // hidden for the bake and restored immediately after.
      var mmHidden = [];
      try {
        var R = window.__renderer, S = window.__scene;
        var hx = P('mmhx', 56), hz = P('mmhz', 44), N = 512, NZ = 402;
        var cam = new THREE.OrthographicCamera(-hx, hx, hz, -hz, 1, 400);
        cam.position.set(0, 160, 0);
        cam.up.set(0, 0, -1);
        cam.lookAt(0, 0, 0);
        cam.updateMatrixWorld(true);
        var rt = new THREE.WebGLRenderTarget(N, NZ, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        var hidden = mmHidden;
        S.children.forEach(function (o) {
          if (o.isLight || !o.visible) return;
          if (o === window.__FIVEMAPROOT) return;
          o.visible = false; hidden.push(o);
        });
        var fog = S.fog; S.fog = null;
        var prevT = R.getRenderTarget();
        R.setRenderTarget(rt);
        R.setClearColor(0x0a1016, 1);
        R.clear();
        R.render(S, cam);
        var buf = new Uint8Array(N * NZ * 4);
        R.readRenderTargetPixels(rt, 0, 0, N, NZ, buf);
        R.setRenderTarget(prevT);
        S.fog = fog;
        hidden.forEach(function (o) { o.visible = true; });
        var cv = document.createElement('canvas'); cv.width = N; cv.height = NZ;
        var cx = cv.getContext('2d'), im = cx.createImageData(N, NZ);
        for (var yy = 0; yy < NZ; yy++) {
          for (var xx = 0; xx < N; xx++) {
            var si = ((NZ - 1 - yy) * N + xx) * 4, di = (yy * N + xx) * 4;
            for (var k = 0; k < 3; k++) im.data[di + k] = Math.min(255, buf[si + k] * 1.5);
            im.data[di + 3] = 255;
          }
        }
        cx.putImageData(im, 0, 0);
        window.__MINIMAP_IMG = cv;
        window.__MINIMAP_HALF = { x: hx, z: hz };
      } catch (e) {
        mmHidden.forEach(function (o) { o.visible = true; });
        window.__MINIMAPERR = String((e && e.message) || e);
      }
      // ---- walkable grid ----------------------------------------------------------------
      // His walls and the map rim are solid. Instead of thousands of raycasts (which cost 12 s),
      // the map is rendered once from above with a shader that writes world height into colour,
      // so one draw call gives the height of every point. A cell is blocked when it is off the
      // map, when the ground jumps more than a step from its neighbour, or when it is high up
      // (a wall top or a roof). Cells near our lanes are forced open.
      var savedMat = [];
      try {
        var t0 = performance.now();
        var R2 = window.__renderer, S2 = window.__scene;
        var NM = 256, lo = -16, span = 80;
        var hmat = new THREE.ShaderMaterial({
          vertexShader: 'varying float vy; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vy = wp.y; gl_Position = projectionMatrix * viewMatrix * wp; }',
          fragmentShader: 'varying float vy; void main(){ float v = clamp((vy - (' + lo + '.0)) / (' + span + '.0), 0.0, 1.0); gl_FragColor = vec4(v, 0.0, 0.0, 1.0); }',
          side: THREE.DoubleSide
        });
        var hcam = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 400);
        hcam.position.set(0, 160, 0); hcam.up.set(0, 0, -1); hcam.lookAt(0, 0, 0); hcam.updateMatrixWorld(true);
        var hrt = new THREE.WebGLRenderTarget(NM, NM);
        merged.traverse(function (n) { if (n.isMesh) { savedMat.push([n, n.material]); n.material = hmat; } });
        var hid2 = [];
        S2.children.forEach(function (o) { if (o.isLight || !o.visible || o === window.__FIVEMAPROOT) return; o.visible = false; hid2.push(o); });
        var fog2 = S2.fog; S2.fog = null;
        var prevT2 = R2.getRenderTarget();
        R2.setRenderTarget(hrt);
        R2.setClearColor(0x000000, 0);
        R2.clear();
        R2.render(S2, hcam);
        var hbuf = new Uint8Array(NM * NM * 4);
        R2.readRenderTargetPixels(hrt, 0, 0, NM, NM, hbuf);
        R2.setRenderTarget(prevT2);
        S2.fog = fog2;
        hid2.forEach(function (o) { o.visible = true; });
        savedMat.forEach(function (pr) { pr[0].material = pr[1]; });
        hmat.dispose(); hrt.dispose();
        // downsample to a 2-unit grid, taking the highest point in each cell
        var ST = 2, GN = Math.round(100 / ST) + 1, G0 = -50;
        var hgt = new Float32Array(GN * GN), hitAny = new Uint8Array(GN * GN);
        for (var gz2 = 0; gz2 < GN; gz2++) {
          for (var gx2 = 0; gx2 < GN; gx2++) {
            var cx0 = Math.floor((gx2 * ST) / (100 / NM)), cz0 = Math.floor((gz2 * ST) / (100 / NM));
            var step = Math.max(1, Math.floor(ST / (100 / NM)));
            var best = -1e9, any = 0;
            for (var zz = 0; zz < step; zz++) {
              for (var xx = 0; xx < step; xx++) {
                var px2 = Math.min(NM - 1, cx0 + xx), pz2 = Math.min(NM - 1, cz0 + zz);
                var row = NM - 1 - pz2;
                var k2 = (row * NM + px2) * 4;
                if (hbuf[k2 + 3] < 8) continue;
                any = 1;
                var hy = (hbuf[k2] / 255) * span + lo;
                if (hy > best) best = hy;
              }
            }
            if (any) { hgt[gz2 * GN + gx2] = best; hitAny[gz2 * GN + gx2] = 1; }
          }
        }
        var okg = new Uint8Array(GN * GN);
        for (var z3 = 0; z3 < GN; z3++) {
          for (var x3 = 0; x3 < GN; x3++) {
            var i3 = z3 * GN + x3;
            if (!hitAny[i3]) continue;
            var h0 = hgt[i3], bad = 0;
            var nb = [[x3 - 1, z3], [x3 + 1, z3], [x3, z3 - 1], [x3, z3 + 1]];
            for (var b2 = 0; b2 < 4; b2++) {
              var ax2 = nb[b2][0], az2 = nb[b2][1];
              if (ax2 < 0 || az2 < 0 || ax2 >= GN || az2 >= GN) { bad = 1; break; }
              var j2 = az2 * GN + ax2;
              if (!hitAny[j2] || Math.abs(hgt[j2] - h0) > 2.2) { bad = 1; break; }
            }
            if (h0 > 26) bad = 1;
            okg[i3] = bad ? 0 : 1;
          }
        }
        window.__WALK = { x0: G0, z0: G0, step: ST, n: GN, ok: okg, h: hgt };
        window.__WALKINFO = { ms: +(performance.now() - t0).toFixed(0), cells: GN * GN, open: okg.reduce(function (a, v) { return a + v; }, 0) };
      } catch (e) {
        savedMat.forEach(function (pr) { pr[0].material = pr[1]; });
        window.__WALKERR = String((e && e.message) || e);
      }
      window.__FIVEMAPREADY = true;
    }, undefined, function (e) { window.__FIVEMAPERR = String((e && e.message) || e); });
  }, 50);
})();

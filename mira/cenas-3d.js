/* ==============================================================
   Relatório 3º Trimestre 2026 (OGDF): cenas em 3D (Three.js).

   Geometria procedural, sem .glb: abre por file://, sem servidor.
   Um único renderizador WebGL desenha todas as cenas e copia cada
   quadro para o canvas do slide visível.

   Regra Zero: cada cena oscila sozinha e repete a história do dado.
   Arrastar gira; Ctrl + roda (ou pinça) dá zoom; duplo clique
   recentraliza. A roda simples continua trocando de slide.
   ============================================================== */
(function () {
    'use strict';
    if (!window.THREE || !window.MiraOrbitControls) return;

    var T3 = window.THREE, renderer;
    try {
        renderer = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) { return; }            /* sem WebGL: as cenas 2D assumem */
    window.__MIRA3D__ = true;
    document.documentElement.classList.add('tres-d');
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T3.PCFSoftShadowMap;

    function css(nome, reserva) {
        return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || reserva;
    }
    /* mistura duas cores: usada só quando o tema não define o tom */
    function mescla(a, b, k) { return '#' + new T3.Color(a).lerp(new T3.Color(b), k).getHexString(); }
    var COR = {
        marca: css('--mira-primary', '#264A8F'), apoio: css('--mira-accent-2', '#17636A'),
        tinta: css('--mira-text', '#1B2A41'), verde: css('--mira-crop', '#3F7F63'),
        alerta: css('--mira-alert', '#98354F'), fundo: css('--mira-bg', '#F6F4EE'),
        suave: css('--mira-3d-texto-suave', css('--mira-text-soft')), claro: css('--mira-3d-claro', '#ffffff')
    };
    /* tons derivados: valem os do tema; se faltarem, saem das cores principais dele.
       Os quatro primeiros são da cor principal: o tom cheio fica para o que o título afirma */
    [
        ['tom2', 'tom-2', 'marca', 'fundo', .08],
        ['tom3', 'tom-3', 'marca', 'fundo', .2],
        ['medio', 'tom-4', 'marca', 'fundo', .5],
        ['leve', 'tom-5', 'marca', 'fundo', .75],
        ['luzChao', '3d-luz-chao', 'tinta', 'fundo', .85],
        ['roxo', '3d-roxo', 'marca', 'alerta', 0.5],
        ['ameixa', '3d-ameixa', 'marca', 'alerta', 0.3],
        ['bola', '3d-bola', 'alerta', 'fundo', 0.5],
        ['ouro', '3d-ouro', 'apoio', 'fundo', 0.4],
        ['terra', '3d-terra', 'tinta', 'fundo', 0.8],
        ['metal', '3d-metal', 'tinta', 'fundo', 0.5],
        ['trilho', '3d-trilho', 'tinta', 'fundo', 0.48],
        ['fio', '3d-fio', 'tinta', 'fundo', 0.38],
        ['haste', '3d-haste', 'tinta', 'fundo', 0.82],
        ['ano25', '3d-ano-anterior', 'tinta', 'fundo', 0.63],
        ['cinza', '3d-cinza', 'tinta', 'fundo', 0.78],
        ['pedra', '3d-pedra', 'tinta', 'fundo', 0.9],
        ['palido', '3d-folha-suave', 'verde', 'fundo', 0.55],
        ['apoio2', '3d-apoio-suave', 'apoio', 'fundo', 0.5],
        ['apoio3', '3d-apoio-claro', 'apoio', 'fundo', 0.57],
        ['alerta3', '3d-alerta-claro', 'alerta', 'fundo', 0.6],
        ['apagada', '3d-apagado', 'marca', 'fundo', 0.8],
        ['rota', '3d-apagado-2', 'marca', 'fundo', 0.88],
        ['vao', '3d-apagado-3', 'marca', 'fundo', 0.88],
        ['caixa', '3d-vidro', 'marca', 'fundo', 0.55],
        ['predio', '3d-parede', 'fundo', 'claro', 0.5],
        ['piso', '3d-piso', 'fundo', 'claro', 0.8],
        ['papel', '3d-papel', 'fundo', 'claro', 0.6]
    ].forEach(function (q) { COR[q[0]] = css('--mira-' + q[1], mescla(COR[q[2]], COR[q[3]], q[4])); });

    /* ---------- ritmo de leitura ----------
       A história corre a 75% da velocidade e, com todas as informações
       na tela, para por 20 s antes de recomeçar. O movimento de fundo
       segue o relógio normal, então a cena nunca congela. */
    var VELOCIDADE = .75, PAUSA = 20000;
    function ritmo(ms, ciclo, cheio) {
        var v = CEL.matches ? 1.5 : VELOCIDADE;       /* no celular os dados chegam logo: quem rola não espera */
        var ida = cheio / v, m = ms % (ida + PAUSA + ciclo - cheio);
        if (m < ida) return m * v;
        return m < ida + PAUSA ? cheio : cheio + m - ida - PAUSA;
    }

    /* ---------- utilitários ---------- */
    function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
    function seg(t, a, b) { return cl((t - a) / (b - a)); }
    function lerp(a, b, k) { return a + (b - a) * k; }
    function eS(k) { return .5 - Math.cos(Math.PI * k) / 2; }
    function eO(k) { return 1 - Math.pow(1 - k, 3); }
    function num(v) { return Math.round(v).toLocaleString('pt-BR'); }
    function dec(v) { return v.toFixed(1).replace('.', ','); }
    function sorte(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    function faixa(n) { return Array.from({ length: n }, function (_, i) { return i; }); }

    function mat(cor, o) {
        return new T3.MeshStandardMaterial(Object.assign({ color: cor, roughness: .5, metalness: .04 }, o || {}));
    }
    function vidro(cor, op) {
        return mat(cor || COR.caixa, { transparent: true, opacity: op || .2, depthWrite: false, roughness: .15 });
    }
    function por(pai, geo, m, x, y, z, sombra) {
        var o = new T3.Mesh(geo, m);
        o.position.set(x || 0, y || 0, z || 0);
        o.castShadow = sombra !== false && !m.transparent;
        o.receiveShadow = !m.transparent;
        pai.add(o);
        return o;
    }
    /* bloco com cantos arredondados, base em y = 0 e altura 1 (use scale.y) */
    function geoBarra(w, d, r) {
        r = Math.min(r === undefined ? .12 : r, w / 2 - .001, d / 2 - .001);
        var s = new T3.Shape(), a = w / 2, b = d / 2;
        s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
        s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b);
        s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
        var g = new T3.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 5 });
        g.rotateX(-Math.PI / 2);
        return g;
    }
    function barra(pai, w, h, d, m, x, y, z, r) {
        var o = por(pai, geoBarra(w, d, r), m, x, y, z);
        o.scale.y = Math.max(h, .001);
        return o;
    }
    function alto(o, h) { o.visible = h > .004; o.scale.y = Math.max(h, .004); }
    function cil(pai, r, h, m, x, y, z, r2) {
        return por(pai, new T3.CylinderGeometry(r2 === undefined ? r : r2, r, h, 28), m, x, y, z);
    }
    function esf(pai, r, m, x, y, z) { return por(pai, new T3.SphereGeometry(r, 30, 22), m, x, y, z); }
    /* traço de referência de 2025 */
    function tracejado(pai, x0, x1, y, z, cor) {
        var g = new T3.Group(), n = Math.max(3, Math.round((x1 - x0) / .3)), p = (x1 - x0) / n;
        var geo = new T3.BoxGeometry(p * .58, .035, .035), m = mat(cor || COR.tinta);
        faixa(n).forEach(function (i) { por(g, geo, m, x0 + p * (i + .5), y, z, false); });
        pai.add(g);
        return g;
    }
    /* caixa de vidro aberta, com arestas */
    function cuba(pai, w, h, d, x, y, z, corAresta) {
        var g = new T3.BoxGeometry(w, h, d);
        por(pai, g, vidro(null, .13), x, y + h / 2, z, false);
        var l = new T3.LineSegments(new T3.EdgesGeometry(g),
            new T3.LineBasicMaterial({ color: corAresta || COR.tinta, transparent: true, opacity: corAresta ? 1 : .5 }));
        l.position.set(x, y + h / 2, z);
        pai.add(l);
    }
    var GEO_ENV = new T3.BoxGeometry(.62, .42, .07);
    function envelope(pai, esc) {
        var g = new T3.Group();
        por(g, GEO_ENV, mat(COR.marca), 0, 0, 0);
        [.04, -.04].forEach(function (z) {
            g.add(new T3.Line(new T3.BufferGeometry().setFromPoints([
                new T3.Vector3(-.29, .19, z), new T3.Vector3(0, -.03, z), new T3.Vector3(.29, .19, z)
            ]), new T3.LineBasicMaterial({ color: COR.claro })));
        });
        g.scale.setScalar(esc || 1);
        pai.add(g);
        return g;
    }

    /* contorno na cor do fundo: linha que passa atrás não atrapalha a leitura */
    var HALO = ['2px 0', '-2px 0', '0 2px', '0 -2px', '1px 1px', '-1px -1px'].map(function (p) { return p + ' 2px ' + COR.fundo; }).join(',');

    /* ---------- motor: uma cena por slide ---------- */
    var cenas = [], V = new T3.Vector3();
    /* celular: cada cena tem composição própria, em pé, com 8 unidades de largura
       e `cel` de altura; os dados ficam ao lado de cada objeto (c.P = true) */
    var CEL = window.matchMedia('(orientation: portrait) and (max-width: 900px), (orientation: landscape) and (max-height: 520px) and (max-width: 1000px)');

    function cena(svgId, o, construir) {
        var svg = document.getElementById(svgId);
        if (!svg) return;
        var palco = svg.parentNode, slide = svg.closest('section');
        svg.style.display = 'none';
        var tela = document.createElement('canvas');
        tela.className = 'tela3d';
        var camada = document.createElement('div');
        camada.className = 'rotulos3d';
        palco.appendChild(tela);
        palco.appendChild(camada);

        var c = {
            tela: tela, ctx: tela.getContext('2d'), camada: camada, palco: palco,
            scene: new T3.Scene(), raiz: new T3.Group(), rotulos: [],
            cam: new T3.PerspectiveCamera(24, 16 / 9, .1, 160),
            visto: 0, relogio: null, fase: 0, solto: true, W: 0, H: 0, desce: o.desce === undefined ? .055 : o.desce,
            balanco: o.balanco === undefined ? .2 : o.balanco, cel: o.cel, sol: null, P: false
        };
        c.scene.add(c.raiz);
        c.scene.add(new T3.HemisphereLight(COR.claro, COR.luzChao, 2.1));
        var sol = new T3.DirectionalLight(COR.claro, 2.1);
        sol.position.set(5, 13, 9);
        sol.castShadow = true;
        sol.shadow.mapSize.setScalar(CEL.matches ? 1024 : 2048);
        sol.shadow.radius = 5;
        sol.shadow.bias = -.0006;
        sol.shadow.normalBias = .03;
        Object.assign(sol.shadow.camera, { left: -12, right: 12, top: 11, bottom: -8, near: 1, far: 40 });
        c.scene.add(sol); c.sol = sol;
        c.scene.add(sol.target);
        if (o.cel) palco.style.setProperty('--ar', (8 / o.cel).toFixed(3));
        if (o.chao !== false) {
            var chao = new T3.Mesh(new T3.PlaneGeometry(90, 60), new T3.ShadowMaterial({ opacity: .13 }));
            chao.rotation.x = -Math.PI / 2;
            chao.receiveShadow = true;
            c.scene.add(chao); c.chao = chao;
        }
        var pos = o.pos || [0, 5.2, 17], alvo = o.alvo || [0, 2.6, 0];
        /* lente longa: menos distorção nas bordas, comparação mais justa */

        /* a roda simples troca de slide; só Ctrl + roda (ou pinça) dá zoom */
        tela.addEventListener('wheel', function (e) { if (!e.ctrlKey) e.stopImmediatePropagation(); }, { passive: true });
        var ctl = new window.MiraOrbitControls(c.cam, tela);
        tela.style.touchAction = 'pan-y';
        ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = .07;
        ctl.minDistance = 12; ctl.maxDistance = 40;
        ctl.minPolarAngle = .35; ctl.maxPolarAngle = 1.54;
        c.mirar = function () {
            if (c.P) {
                c.cam.position.set(0, .2, 1).normalize().multiplyScalar(o.cel / 2 / Math.tan(Math.PI / 15) + .8);
                c.cam.position.y += o.cel / 2;
                ctl.target.set(0, o.cel / 2, 0);
            } else {
                c.cam.position.fromArray(pos).sub(V.fromArray(alvo)).multiplyScalar(1.51).add(V);
                ctl.target.set(alvo[0], alvo[1], alvo[2]);
            }
            sol.target.position.y = c.P ? o.cel / 2 : 0;
            sol.position.y = 13 + sol.target.position.y;
            if (c.chao) c.chao.visible = !c.P;
            ctl.update(); ctl.saveState();
        };
        var volta = null;
        ctl.addEventListener('start', function () { c.solto = false; clearTimeout(volta); });
        ctl.addEventListener('end', function () { volta = setTimeout(function () { c.solto = true; }, 2500); });
        tela.addEventListener('dblclick', function () { ctl.reset(); c.solto = true; });
        c.ctl = ctl;

        /* rótulo em HTML preso a um ponto 3D; linhas: [texto, px em 720p, peso, cor] */
        c.rotulo = function (pai, x, y, z, linhas, anc) {
            var d = document.createElement('div');
            var filhos = linhas.map(function (l) {
                var e = document.createElement('div');
                e.textContent = l[0];
                e.style.fontSize = (l[1] || 16) / 16 + 'em';
                e.style.fontWeight = l[2] || 500;
                if (l[3]) e.style.color = l[3];
                if (l[3] !== COR.claro) e.style.textShadow = HALO;
                d.appendChild(e);
                return e;
            });
            d.style.textAlign = anc === 'e' ? 'left' : anc === 'd' ? 'right' : 'center';
            camada.appendChild(d);
            var r = {
                p: new T3.Vector3(x, y, z), pai: pai, el: d, ax: anc === 'e' ? 0 : anc === 'd' ? -100 : -50, op: 1,
                txt: function (i, s) { if (filhos[i].textContent !== s) filhos[i].textContent = s; },
                cor: function (i, s) { if (filhos[i].__c !== s) { filhos[i].__c = s; filhos[i].style.color = s; filhos[i].style.textShadow = s === COR.claro ? 'none' : HALO; } }
            };
            c.rotulos.push(r);
            return r;
        };
        /* monta (ou remonta, se o aparelho mudar de modo) a cena */
        c.montar = function () {
            c.raiz.traverse(function (x) {
                if (x.geometry) x.geometry.dispose();
                if (x.material) x.material.dispose();
            });
            c.raiz.clear(); camada.textContent = ''; c.rotulos = [];
            c.P = !!o.cel && CEL.matches; c.relogio = null;
            c.quadro = construir(c.raiz, c);
            c.mirar();
        };
        c.montar();
        new IntersectionObserver(function (es) {
            es.forEach(function (e) { c.visto = e.intersectionRatio; if (c.visto < (c.P ? .02 : .6)) c.relogio = null; });
        }, { threshold: [0, .02, .3, .6, .9] }).observe(palco);
        cenas.push(c);
    }

    /* fora da tela, devolve a memória: celular tem pouca */
    function soltar(c) {
        if (!c.W) return;
        c.W = c.H = 0; c.tela.width = c.tela.height = 1;
        if (c.sol.shadow.map) { c.sol.shadow.map.dispose(); c.sol.shadow.map = null; }
    }

    function medir(c) {
        var w = c.palco.clientWidth, h = c.palco.clientHeight;
        if (!w || !h) return false;
        var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        var W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (W !== c.W || H !== c.H || c.modo !== CEL.matches) {
            c.modo = CEL.matches;
            if (c.P !== (!!c.cel && c.modo)) c.montar();
            c.W = c.tela.width = W; c.H = c.tela.height = H; c.w = w; c.h = h;
            c.cam.fov = 24;
            if (c.modo && !c.cel) {                   /* capa em pé: o conjunto de esferas gira junto */
                var pe = h > w;
                c.raiz.rotation.z = pe ? Math.PI / 2 : 0;
                if (pe) c.cam.fov = 42;
                c.cam.clearViewOffset(); c.cam.aspect = w / h; c.cam.updateProjectionMatrix();
            } else if (c.modo) { c.cam.clearViewOffset(); c.cam.aspect = w / h; c.cam.updateProjectionMatrix(); }
            else {
                c.raiz.rotation.z = 0;
                c.cam.aspect = w / h;
                c.cam.updateProjectionMatrix();
                c.cam.setViewOffset(w, h, 0, -h * c.desce, w, h);     /* abre espaço para o título */
            }
            c.camada.style.fontSize = 16 * (c.P ? w / 378 : h / 720) + 'px';
        }
        return true;
    }

    var tamW = 0, tamH = 0, antes = 0;
    function laco(ms) {
        requestAnimationFrame(laco);
        var dt = Math.min(60, ms - antes); antes = ms;
        cenas.forEach(function (c) {
            if (c.visto <= 0) { if (CEL.matches) soltar(c); return; }
            if (!medir(c)) return;
            if (c.visto >= (c.P ? .3 : .6) && c.relogio === null) c.relogio = ms;
            var t = c.relogio === null ? 0 : ms - c.relogio;
            if (c.solto) c.fase += dt;
            c.raiz.rotation.y = Math.sin(c.fase / 3600) * (c.P ? .09 : c.balanco);
            c.quadro(t, ms);
            c.ctl.update();
            if (tamW !== c.W || tamH !== c.H) { renderer.setSize(c.W, c.H, false); tamW = c.W; tamH = c.H; }
            renderer.render(c.scene, c.cam);
            c.ctx.clearRect(0, 0, c.W, c.H);
            c.ctx.drawImage(renderer.domElement, 0, 0);
            c.rotulos.forEach(function (r) {
                V.copy(r.p); r.pai.localToWorld(V); V.project(c.cam);
                r.el.style.opacity = r.op;
                r.el.style.transform = 'translate(' + ((V.x + 1) / 2 * c.w).toFixed(1) + 'px,' + ((1 - V.y) / 2 * c.h).toFixed(1) +
                    'px) translate(' + r.ax + '%,-50%)';
            });
        });
    }

    /* ============ CAPA E ENCERRAMENTO: esferas da árvore do logo ============ */
    function esferas(raiz) {
        var paleta = [COR.marca, COR.roxo, COR.alerta, COR.ameixa, COR.apoio];
        var pos = [[-8.2, 3.6, 0, 1.5], [-6.1, -3.3, 1, 1.15], [-9, -1.4, -2, 1], [8.3, 3.2, -1, 1.7], [6.6, -3.4, 1, 1.25],
            [9.2, -.6, -2, 1.1], [-4.6, 4.6, -3, .75], [4.4, 4.9, -3, .7], [-3.2, -4.7, 0, .5], [3.4, -4.8, 0, .55],
            [-6.4, .9, -4, .6], [6.5, .9, -4, .65]];
        var es = pos.map(function (p, i) {
            return { o: por(raiz, new T3.SphereGeometry(p[3], 40, 30), mat(new T3.Color(paleta[i % 5]).lerp(new T3.Color(COR.claro), .5), { roughness: .4 }), p[0], p[1], p[2], false), p: p, i: i };
        });
        return function (t, ms) {
            es.forEach(function (e) {
                e.o.position.y = e.p[1] + Math.sin(ms / 1900 + e.i * 1.7) * .28;
                e.o.position.x = e.p[0] + Math.cos(ms / 2700 + e.i * 2.1) * .2;
            });
        };
    }

    /* ============ 2 · Caixa de vidro que enche de cartas ============ */
    function vozes(raiz, c) {
        var P = c.P, X = P ? -1.3 : -3.6, Y = P ? 3.3 : 0, W = P ? 3.9 : 4.8, D = P ? 2.4 : 3.2, H = P ? 4.2 : 5.4, MAX = 100000, ANT = 78930, ATUAL = 90155, N = 34, hf = H / N;
        cuba(raiz, W, H, D, X, Y, 0);
        var g = geoBarra(W - .4, D - .4, .08), claras = [mat(COR.leve), mat(COR.medio)], fortes = [mat(COR.marca), mat(COR.tom2)];
        var folhas = faixa(N).map(function (i) {
            var o = por(raiz, g, ((i + .5) * MAX / N > ANT ? fortes : claras)[i % 2], X + (sorte(i) - .5) * .16, Y + i * hf + .02, (sorte(i + 50) - .5) * .16);
            return o;
        });
        var yA = Y + H * ANT / MAX, XD = X + W / 2 + .4;
        [D / 2 + .06, -D / 2 - .06].forEach(function (z) { tracejado(raiz, X - W / 2 - .2, X + W / 2 + .2, yA, z); });
        if (P) c.rotulo(raiz, XD, yA - .35, 0, [['78.930', 18, 700, COR.suave], ['em 2025', 13.5, 500, COR.suave]], 'e');
        else c.rotulo(raiz, X - 2.75, yA, 1.66, [['2025', 15, 600, COR.suave], ['78.930', 17, 700]], 'd');
        var cartas = faixa(13).map(function (i) {
            return { o: envelope(raiz, P ? 1 : 1.25), t0: 1000 + i * 490, x: X + (sorte(i) - .5) * 2.2, z: (sorte(i + 9) - .5) * 1.4, i: i };
        });
        if (!P) c.rotulo(raiz, 4.2, 5.2, 0, [['3º trimestre 2025', 16, 600, COR.suave], ['78.930', 28, 700, COR.suave]]);
        var extra = c.rotulo(raiz, P ? XD : X + 2.95, P ? yA + .55 : H * (ANT + ATUAL) / 2 / MAX, 0, [['+11.225', P ? 22 : 20, 800, COR.marca]], 'e');
        var v26 = P ? c.rotulo(raiz, 0, 9.5, 0, [['manifestações no 3º trimestre de 2026', 14, 600, COR.suave], ['0', 58, 800]]) : c.rotulo(raiz, 4.2, 3.72, 0, [['3º trimestre 2026', 17, 600, COR.suave], ['0', 74, 800]]);
        var ganho = P ? c.rotulo(raiz, XD, Y + 1.35, 0, [['+14,2%', 32, 800, COR.marca], ['sobre 2025', 14, 600, COR.suave]], 'e') : c.rotulo(raiz, 4.2, 1.95, 0, [['+14,2% sobre 2025', 42, 800, COR.marca], ['+11.225 manifestações', 17, 500, COR.suave]]);
        if (P) c.rotulo(raiz, 0, 2.62, 0, [['crescimento em cada mês, sobre 2025', 13.5, 600, COR.suave]]);
        var bm = [];
        var meses = [['julho', '+15,9%', 15.9], ['agosto', '+17,9%', 17.9], ['setembro', '+9,2%', 9.2]].map(function (m, i) {
            if (P) {
                var x = (i - 1) * 2.4, hm = m[2] * .05;
                bm.push({ o: barra(raiz, 1.5, hm, .7, mat(COR.medio), x, .75, 0, .1), h: hm });
                c.rotulo(raiz, x, .36, .3, [[m[0], 14.5, 600]]);
                return c.rotulo(raiz, x, .75 + hm + .45, 0, [[m[1], 20, 800, COR.marca]]);
            }
            return c.rotulo(raiz, 2.2 + i * 2, .45, 0, [[m[1], 20, 700], [m[0], 15, 500, COR.suave]]);
        });
        return function (ms) {
            var t = ritmo(ms, 12600, 10300), some = 1 - seg(t, 10400, 10900);
            var v = ATUAL * eS(seg(t, 1000, 7600)) * (1 - eS(seg(t, 10700, 11900)));
            var cheio = v / MAX * N;
            folhas.forEach(function (f, i) { alto(f, cl(cheio - i) * (hf - .035)); });
            v26.txt(1, num(v));
            ganho.op = extra.op = seg(t, 7400, 8200) * some;
            meses.forEach(function (m) { m.op = seg(t, 8300, 9100) * some; });
            bm.forEach(function (b, i) { alto(b.o, b.h * eS(seg(t, 7600 + i * 300, 8700 + i * 300)) * some * (1 + .03 * Math.sin(ms / 700 + i))); });
            var topo = Y + v / MAX * H;
            cartas.forEach(function (k) {
                var q = seg(t, k.t0, k.t0 + 950);
                k.o.visible = q > 0 && q < 1;
                k.o.position.set(k.x, lerp(P ? Y + H + 1 : 7.2, topo + .2, q * q), k.z);
                k.o.rotation.set(q * 2 + k.i, k.i, Math.sin(q * 5 + k.i) * .5);
            });
        };
    }

    /* ============ 3 · Dois tanques: demanda, tempo e transbordo ============ */
    function tanques(raiz, c) {
        var P = c.P, Y = P ? 3.7 : 0, H = P ? 2.6 : 3.1, BASE = Y + .95, W = P ? 2.8 : 4, DP = P ? 1.7 : 2.4, XT = P ? 1.98 : 5;
        var anos = [
            { ano: '2025', dem: '78.930', q: 78930, dias: 9.1, prazo: '97,8%', fora: 2.2, x: -XT, t0: 1000 },
            { ano: '2026', dem: '90.155', q: 90155, dias: 9.7, prazo: '93,0%', fora: 7, x: XT, t0: 4800 }
        ];
        var metal = mat(COR.metal, { roughness: .3, metalness: .35 });
        anos.forEach(function (a, i) {
            cuba(raiz, W, H, DP, a.x, BASE, 0);
            por(raiz, new T3.BoxGeometry(W + (P ? .9 : 1.3), .08, DP + 1.1), mat(COR.pedra), a.x, Y + .04, 0);
            a.agua = barra(raiz, W - .1, 1, DP - .1, mat(COR.medio, { transparent: true, opacity: .7, roughness: .15 }), a.x, BASE, 0, .05);
            a.poca = barra(raiz, W + (P ? .8 : 1.2), 1, DP + 1, mat(COR.alerta, { roughness: .3 }), a.x, Y + .08, 0, .2);
            faixa(2).forEach(function (k) { barra(raiz, .24, .87, DP - .3, metal, a.x + (k ? 1 : -1) * (W / 2 - .5), Y + .08, 0, .05); });
            var cano = cil(raiz, .14, 1.4, metal, a.x - .6, BASE + H + 1.05, 0); cano.rotation.z = Math.PI / 2;
            cil(raiz, .14, .55, metal, a.x, BASE + H + .85, 0);
            a.reg = por(raiz, new T3.BoxGeometry(.7, .1, .16), mat(COR.tinta), a.x - .6, BASE + H + 1.32, 0);
            a.jato = cil(raiz, .5, 1, mat(COR.medio, { transparent: true, opacity: .85 }), a.x, 0, 0);
            a.gotas = faixa(10).map(function () { return esf(raiz, .085, mat(COR.tom3), 0, 0, 0); });
            if (P) c.rotulo(raiz, a.x, BASE + H + 2.35, 0, [[a.ano, 21, 800, i ? COR.marca : COR.suave], [a.dem, 29, 800], ['manifestações', 14, 500, COR.suave]]);
            else {
            c.rotulo(raiz, a.x - 2, BASE + H + 1.1, 0, [[a.ano, 29, 800, i ? COR.marca : COR.suave]], 'd');
            c.rotulo(raiz, a.x + .4, BASE + H + 1.05, 0, [[a.dem, 22, 800], ['manifestações', 14, 500, COR.suave]], 'e');
            }
            a.nivel = c.rotulo(raiz, a.x, BASE + H * .5, DP / 2, [[dec(a.dias) + ' dias', 22, 700], ['tempo médio', 15, 600]]);
            a.rot = c.rotulo(raiz, a.x, P ? Y - 1.05 : -.55, P ? 1 : 1.9, P ? [[a.prazo, 26, 800, i ? COR.marca : COR.suave], ['no prazo', 14, 600], [dec(a.fora) + '% fora do prazo', 15.5, 700, COR.alerta]] : [[a.prazo + ' no prazo', i ? 34 : 25, 800, i ? COR.marca : COR.suave], ['fora do prazo: ' + dec(a.fora) + '%', i ? 20 : 17, 700, COR.alerta]]);
        });
        if (P) por(raiz, new T3.BoxGeometry(7.4, .02, .02), mat(COR.cinza), 0, 1.55, 0, false);
        var delta = P ? [['+14,2%', 'demanda', COR.marca, 25], ['+0,6 dia', 'tempo médio', COR.tinta, 21], ['+4,8 p.p.', 'fora do prazo', COR.alerta, 25]].map(function (d, i) {
            return c.rotulo(raiz, (i - 1) * 2.65, .65, 0, [[d[0], d[3], 800, d[2]], [d[1], 14, 600, COR.suave]]);
        }) : [[4.6, '+14,2%', 'demanda', COR.marca, 36], [2.6, '+0,6 dia', 'tempo médio', COR.suave, 21], [.5, '+4,8 p.p.', 'fora do prazo', COR.alerta, 36]]
            .map(function (d) { return c.rotulo(raiz, 0, d[0], 0, [[d[1], d[4], 800, d[3]], [d[2], 16, 600, COR.suave]]); });
        return function (ms) {
            var t = ritmo(ms, 13200, 11200), ralo = eS(seg(t, 11600, 12900));
            anos.forEach(function (a) {
                var abre = seg(t, a.t0 - 400, a.t0) * (1 - seg(t, 11300, 11700));
                var k = eS(seg(t, a.t0, a.t0 + 3000)) * (1 - ralo), h = H * a.dias / 10 * k;
                alto(a.agua, h);
                a.reg.rotation.y = abre * 1.3;
                var y1 = BASE + H + .6, y0 = BASE + h, r = .26 * a.q / 90155 * abre;
                a.jato.visible = r > .01;
                a.jato.scale.set(r, y1 - y0, r); a.jato.position.y = (y0 + y1) / 2;
                a.nivel.op = seg(t, a.t0 + 2300, a.t0 + 2900) * (1 - ralo);
                a.rot.op = seg(t, a.t0 + 3000, a.t0 + 3600) * (1 - seg(t, 11400, 11900));
                alto(a.poca, .5 * a.fora / 7 * seg(t, a.t0 + 2600, a.t0 + 3600) * (1 - ralo));
                var ativos = k > .95 && ralo === 0 ? Math.round(a.fora * 1.3) : 0;
                a.gotas.forEach(function (g, j) {
                    g.visible = j < ativos;
                    var u = ((ms + j * 1700 / (ativos || 1)) % 1700) / 1700, lado = j % 2 ? 1 : -1;
                    g.position.set(a.x + lado * (W / 2 + .12 + u * .35), BASE + H - (BASE + H - Y - .3) * u * u + Math.sin(u * 3.14) * .2, (sorte(j) - .5) * DP * .8);
                });
            });
            delta.forEach(function (d) { d.op = seg(t, 8400, 9200) * (1 - seg(t, 11400, 11900)); });
        };
    }

    /* ============ 4 · Horta: a reclamação cresce, o resto murcha ============ */
    function horta(raiz, c) {
        var dados = [['Reclamação', 61656, 75016, '+21,7%'], ['Solicitação', 7601, 6559, '−13,7%'], ['Elogio', 5657, 5368, '−5,1%'],
            ['Denúncia', 2757, 2570, '−6,8%'], ['Informação', 835, 436, '−47,8%'], ['Sugestão', 424, 206, '−51,4%']];
        var P = c.P, HB = P ? 2.15 : 3.1, y0 = .5;
        function piso(i) { return P ? (i < 3 ? 6.15 : 1.05) : 0; }
        (P ? [0, 3] : [0]).forEach(function (i) { barra(raiz, P ? 7.7 : 16.4, y0 - (P ? .1 : 0), P ? 1.9 : 3, mat(COR.terra, { roughness: .95 }), 0, piso(i) + (P ? .1 : 0), 0, .3); });
        var folhaG = new T3.SphereGeometry(1, 18, 12), verde = mat(COR.verde, { roughness: .6 }), palido = mat(COR.palido, { roughness: .7 });
        var ano = c.rotulo(raiz, P ? 3.8 : 8, P ? 10.95 : 5.55, 0, [['2025', P ? 24 : 27, 800, COR.suave], ['tracejado: altura de 2025', P ? 13.5 : 15, 500, COR.suave]], 'd');
        var ps = dados.map(function (d, i) {
            var x = P ? (i % 3 - 1) * 2.55 : -6.8 + 2.72 * i, yi = piso(i) + y0, p = new T3.Group(); p.position.set(x, yi, 0); raiz.add(p);
            var h25 = HB * (i ? 1 : 1.15), share = (P ? .72 : 1) * (.16 + .62 * Math.sqrt(d[2] / 90155));
            tracejado(raiz, x - .75, x + .75, yi + h25, .2);
            var caule = por(p, new T3.CylinderGeometry(i ? .06 : .1, i ? .08 : .14, 1, 12), i ? palido : verde, 0, 0, 0);
            var folhas = faixa(5).map(function (j) {
                var f = por(p, folhaG, i ? palido : verde), a = j * 2.4;
                f.rotation.set(0, -a, .4);
                return { o: f, k: .2 + .14 * j, a: a, s: share * (1 - j * .09) };
            });
            var flor = esf(p, i ? .2 : .34, mat(i ? COR.medio : COR.marca, { roughness: .35 }), 0, 0, 0);
            var val = c.rotulo(p, 0, 0, 0, [['', P ? (i ? 17 : 25) : i ? 18 : 34, i ? 600 : 800, i ? COR.suave : COR.marca], [d[3], P ? (i ? 19 : 22) : i ? 20 : 27, 800, i ? COR.tinta : COR.marca]]);
            c.rotulo(raiz, x, P ? piso(i) - .4 : -.5, P ? .9 : 1.5, [[d[0], P ? 16 : 18, 700], ['2025: ' + num(d[1]), P ? 13.5 : 14, 500, COR.suave]]);
            return { d: d, i: i, p: p, caule: caule, folhas: folhas, flor: flor, val: val, h25: h25 };
        });
        return function (ms) {
            var t = ritmo(ms, 12600, 10300), volta = eS(seg(t, 10400, 12000)), a26 = t > 1200 && t < 11200;
            ano.txt(0, a26 ? '2026' : '2025'); ano.cor(0, a26 ? COR.marca : COR.suave);
            ps.forEach(function (p) {
                var k = (p.i ? eS(seg(t, 4700, 6900)) : eS(seg(t, 1200, 4200))) * (1 - volta);
                var v = lerp(p.d[1], p.d[2], k), h = p.h25 * v / p.d[1];
                p.p.rotation.z = Math.sin(ms / 1500 + p.i) * .025;
                p.caule.scale.y = h; p.caule.position.y = h / 2;
                p.folhas.forEach(function (f) {
                    var s = f.s * (.7 + .3 * h / HB);
                    f.o.scale.set(s, s * .16, s * .45);
                    f.o.position.set(Math.cos(f.a) * s * .85, h * f.k + .1, Math.sin(f.a) * s * .85);
                });
                p.flor.position.y = h;
                p.val.p.y = (P ? Math.max(h, p.h25) : h) + (P ? (p.i ? .72 : .95) : p.i ? .8 : 1.1);
                p.val.txt(0, num(v)); p.val.txt(1, k > .05 ? p.d[3] : '\u00a0');
            });
        };
    }

    /* ============ 5 · Esteira que separa por prazo ============ */
    function esteira(raiz, c) {
        var fx = [['Até 5 dias', 39.8, 37.9], ['6 a 20 dias', 57.9, 55], ['21 a 30 dias*', 1.9, 6.8, true], ['Mais de 30 dias', .4, .4]];
        var P = c.P, Y = P ? 2.3 : 0, H = P ? 4 : 3, ESC = 60, W = P ? 1.5 : 2.7, YE = P ? 7.7 : 4.55, XB = P ? 3.75 : 8.3, DC = P ? 1.4 : 2, metal = mat(COR.metal, { metalness: .3, roughness: .35 });
        barra(raiz, XB * 2, .2, 1.3, mat(COR.trilho), 0, YE - .1, -.9, .1);
        var rolos = [-XB, XB].map(function (x) {
            var r = new T3.Group(); r.position.set(x, YE, -.9); raiz.add(r);
            cil(r, .32, 1.4, metal, 0, 0, 0).rotation.x = Math.PI / 2;
            por(r, new T3.BoxGeometry(.5, .08, 1.44), mat(COR.tinta), 0, 0, 0);
            return r;
        });
        var ano = c.rotulo(raiz, P ? 3.8 : 8.3, P ? 9.3 : 5.6, 0, [['2025', P ? 24 : 27, 800, COR.suave]], 'd');
        var cs = fx.map(function (f, i) {
            var x = P ? (i - 1.5) * 1.93 : -5.85 + 3.9 * i, cor = f[3] ? COR.alerta : COR.leve;
            cuba(raiz, W, H, DC, x, Y, 0, f[3] ? COR.alerta : null);
            tracejado(raiz, x - W / 2 - .15, x + W / 2 + .15, Y + H * f[1] / ESC, DC / 2 + .06);
            var n = barra(raiz, W - .12, 1, DC - .14, mat(cor), x, Y + .01, 0, .05);
            var r = c.rotulo(raiz, x, P ? Y - .95 : -.72, P ? .8 : 1.3, [['', P ? (f[3] ? 30 : 21) : f[3] ? 38 : 22, f[3] ? 800 : 700, f[3] ? COR.alerta : P ? COR.tinta : COR.suave]].concat(P ? [['Até|5 dias', '6 a|20 dias', '21 a|30 dias*', 'Mais de|30 dias'][i].split('|')].reduce(function (a, q) { return a.concat(q.map(function (s) { return [s, 14.5, f[3] ? 800 : 600]; })); }, []) : [[f[0], f[3] ? 19 : 16, f[3] ? 800 : 600, f[3] ? COR.tinta : COR.suave]], [['2025: ' + dec(f[1]) + '%', P ? 13 : 14, 500, COR.suave]]));
            return { f: f, x: x, n: n, r: r };
        });
        if (!P) c.rotulo(raiz, 0, -1.72, 1.3, [['* Denúncias de 21 a 30 dias estão dentro do prazo legal prorrogado. Fora do prazo: 2,2% em 2025, 7,0% em 2026.', 14, 500, COR.suave]]);
        var chave = c.rotulo(raiz, P ? -3.8 : -8.3, P ? 9.3 : 5.62, 0, [['', P ? 25 : 34, 800, COR.alerta]], 'e');
        var N = 16, PER = 3600, mN = mat(COR.medio), mA = mat(COR.alerta), gF = new T3.BoxGeometry(.42, .3, .5);
        var fichas = faixa(N).map(function () { var o = por(raiz, gF, mN); if (P) o.scale.setScalar(.72); return o; });
        function escolhe(r, k) {
            var s = 0, tot = 0, i;
            for (i = 0; i < 4; i++) tot += lerp(fx[i][1], fx[i][2], k);
            for (i = 0; i < 4; i++) { s += lerp(fx[i][1], fx[i][2], k) / tot; if (r <= s) return i; }
            return 3;
        }
        return function (ms) {
            var t = ritmo(ms, 12600, 10300), k = eS(seg(t, 1200, 6200)) * (1 - eS(seg(t, 10400, 11800)));
            ano.txt(0, k > .5 ? '2026' : '2025'); ano.cor(0, k > .5 ? COR.marca : COR.suave);
            chave.txt(0, dec(lerp(2.2, 7, k)) + '% fora do prazo');
            rolos.forEach(function (r) { r.rotation.z = -ms / 350; });
            cs.forEach(function (q) { var v = lerp(q.f[1], q.f[2], k); alto(q.n, H * v / ESC); q.r.txt(0, dec(v) + '%'); });
            fichas.forEach(function (o, j) {
                var f = ms + j * PER / N, ci = Math.floor(f / PER), u = (f % PER) / PER, a = escolhe(sorte(j * 31 + ci * 7), k), q = cs[a];
                var corre = (q.x + XB) / XB / 2 * .7;
                o.material = u >= corre && q.f[3] ? mA : mN;
                if (u < corre) { o.position.set(lerp(.2 - XB, q.x, u / corre), YE + .26, -.9); o.rotation.x = 0; o.visible = true; return; }
                var d = seg(u, corre, corre + .2);
                o.position.set(q.x, lerp(YE + .26, Y + H * lerp(q.f[1], q.f[2], k) / ESC + .2, d * d), lerp(-.9, 0, eO(d)));
                o.rotation.x = d * 3; o.visible = d < 1;
            });
        };
    }

    /* ============ 6 · Filas de senhas por órgão ============ */
    function filas(raiz, c) {
        /* mensagem do título no alto: a fatia das três secretarias, em três
           tons. Abaixo, o detalhe por órgão repete os mesmos tons */
        var dados = [['SES', 'agendamento de consultas', 23468, 19158, '+22,5%', COR.marca], ['DF Legal', 'fiscalização de ambulantes', 11579, 6958, '+66,4%', COR.tom2],
            ['SEE', 'cartão uniforme escolar', 7302, 5861, '+24,6%', COR.tom3], ['DETRAN (autarquia)', 'fiscalização de trânsito', 6127, 4301, '+42,5%', COR.apoio2]];
        var P = c.P, X0 = P ? -3.6 : -3.6, L = P ? 4.6 : 8.2, PASSO = P ? .25 : .33, SOBE = .4, CINZA = COR.ano25, gS = geoBarra(P ? .16 : .2, P ? .3 : .4, .05), LG = P ? 7.9 : 16.9;
        function deitada(cor, h, d, y, z) {
            var o = por(raiz, new T3.BoxGeometry(1, h, d), mat(cor), 0, y + h / 2, z);
            return function (x, w) { o.visible = w > .01; o.scale.x = Math.max(w, .01); o.position.x = x + w / 2; };
        }

        /* destaque: 47% contra 40,5% */
        var BW = P ? 7.5 : 16.4, BX = -BW / 2, YH = P ? 8.55 : 4.05, ZH = P ? -1.6 : -3, soma = 0;
        barra(raiz, LG, YH + .5, .8, mat(COR.pedra), 0, 0, ZH - .4, .06);
        barra(raiz, LG, YH, .7, mat(COR.pedra), 0, 0, ZH + .35, .06);
        por(raiz, new T3.BoxGeometry(BW, .66, .56), vidro(COR.medio, .22), 0, YH + .84, ZH - .35, false);
        por(raiz, new T3.BoxGeometry(BW, .3, .4), vidro(COR.medio, .22), 0, YH + .16, ZH + .35, false);
        var fatias = dados.slice(0, 3).map(function (d) {
            var w = BW * d[2] / 90155, f = { ini: soma, w: w, b: deitada(d[5], .68, .58, YH + .5, ZH - .35) };
            f.r = c.rotulo(raiz, BX + soma + w / 2, YH + .84, ZH - .05, [[P && w < 1.5 ? '' : d[0], P ? 16 : 19, 800, COR.claro]]);
            soma += w;
            return f;
        });
        var b25 = deitada(CINZA, .32, .42, YH, ZH + .35);
        var p26 = P ? c.rotulo(raiz, BX, YH + 1.95, ZH, [['47% da demanda', 31, 800, COR.marca], ['SES + DF Legal + SEE juntas, em 2026', 14.5, 600]], 'e') : c.rotulo(raiz, BX + soma + .2, YH + .84, ZH - .05, [['47% da demanda em 2026', 33, 800, COR.marca]], 'e');
        var p25 = c.rotulo(raiz, BX + BW * .405 + .2, YH + .16, ZH + .56, [['40,5% em 2025', P ? 14.5 : 18, 700, COR.suave]], 'e');
        if (!P) c.rotulo(raiz, BX, YH + 1.62, ZH - .35, [['SES + DF Legal + SEE juntas', 19, 700]], 'e');

        /* detalhe por órgão */
        var ls = dados.map(function (d, i) {
            var y = P ? 6.55 - i * 1.75 : 2.85 - i * .93, z = P ? -.4 + i * 1.2 : -1.45 + i * 1.2;
            barra(raiz, LG, y + SOBE, .6, mat(COR.pedra), 0, 0, z - .3, .06);
            barra(raiz, LG, y, .6, mat(COR.pedra), 0, 0, z + .3, .06);
            if (P) c.rotulo(raiz, X0 - .1, y + SOBE + .95, z - .28, [[d[0], 16, 800], [d[1], 13.5, 500, COR.suave]], 'e');
            else c.rotulo(raiz, X0 - .45, y + .45, z, [[d[0], 18, 700], [d[1], 14, 500, COR.suave]], 'd');
            var n = Math.max(1, Math.round(L * d[2] / 23468 / PASSO)), m = mat(d[5]);
            var ss = faixa(n).map(function () { return por(raiz, gS, m, 0, y + SOBE, z - .28); });
            var r = c.rotulo(raiz, 0, y + SOBE + .27, z - .28, [[num(d[2]) + '  (' + d[4] + ')', P ? 15.5 : 17, P ? 800 : 700]], 'e');
            var r25 = c.rotulo(raiz, 0, y + .14, z + .28, [[num(d[3]) + ' em 2025', P ? 13 : 14.5, 600, COR.suave]], 'e');
            return { n: n, ss: ss, r: r, r25: r25, w25: L * d[3] / 23468, b25: deitada(CINZA, .24, .34, y, z + .28) };
        });
        return function (ms) {
            var t = ritmo(ms, 12800, 10500), k = seg(t, 5600, 9400), sai = eS(seg(t, 10700, 12200)), some = 1 - seg(t, 10600, 11200);
            b25(BX, BW * .405 * eS(seg(t, 400, 1500)) * (1 - sai));
            p25.op = seg(t, 1200, 1700) * some;
            var v = soma * eS(seg(t, 1500, 3800)) * (1 - sai);
            fatias.forEach(function (f) {
                var w = Math.max(0, Math.min(f.w, v - f.ini));
                f.b(BX + f.ini, w); f.r.op = seg(w / f.w, .85, 1) * some;
            });
            p26.op = seg(t, 3400, 4100) * some;
            ls.forEach(function (l, i) {
                var ult = 0;
                l.ss.forEach(function (s, j) {
                    var ch = eO(cl(k * (l.n * 1.15 + 3) - j - i * .8)), x = X0 + j * PASSO + (1 - ch) * 1.5 - sai * (l.n * PASSO + .6);
                    s.position.x = x; s.visible = ch > .02 && x > X0 - .25;
                    /* onda leve percorre a fila durante a leitura */
                    s.scale.y = .44 * Math.max(.05, ch) * (1 + .1 * Math.max(0, Math.sin(ms / 500 - j * .45)));
                    if (ch > .5) ult = j;
                });
                var w = l.w25 * eS(seg(t, 4300 + i * 200, 5300 + i * 200));
                l.b25(X0 - .1, w * (1 - sai));
                l.r25.p.x = X0 + w + .1; l.r25.op = seg(t, 4900 + i * 200, 5500 + i * 200) * some;
                l.r.p.x = X0 + (ult + 1) * PASSO + .1; l.r.op = seg(k, .15, .35) * some;
            });
        };
    }

    /* ============ 7 · Cidade: altura = volume, janela = assunto ============ */
    function cidade(raiz, c) {
        var CORES = { 'Saúde': COR.marca, 'Infraestrutura': COR.apoio3, 'Segurança e cidadania': COR.alerta3 };
        var dados = [['Plano Piloto', 'Saúde', 8934], ['Ceilândia', 'Saúde', 4523], ['Taguatinga', 'Infraestrutura', 3901], ['Samambaia', 'Saúde', 2405],
            ['Gama', 'Saúde', 2215], ['Santa Maria', 'Saúde', 1774], ['Guará', 'Segurança e cidadania', 1657], ['Planaltina', 'Saúde', 1536],
            ['Paranoá', 'Saúde', 1303], ['Sobradinho', 'Saúde', 1072]];
        var P = c.P, HM = P ? 4.3 : 5.1, W = P ? .98 : 1.14, JAN = P ? .28 : .33, AND = .235, apagada = new T3.Color(COR.apagada), M4 = new T3.Matrix4();
        function piso(i) { return P ? (i < 5 ? 4.75 : 1.75) : 0; }
        (P ? [0, 5] : [0]).forEach(function (i) { barra(raiz, P ? 7.9 : 17.4, .12, P ? 1.8 : 3, mat(COR.pedra), 0, piso(i), 0, .3); });
        Object.keys(CORES).forEach(function (k, i) {
            var lx = [-3.8, -2.15, .4][i];
            esf(raiz, P ? .12 : .14, mat(CORES[k]), P ? lx : 3.7, P ? .3 : 5.6 - i * .48, 0);
            c.rotulo(raiz, P ? lx + .22 : 4, P ? .3 : 5.6 - i * .48, 0, [[k, P ? 14 : i ? 16 : 20, i ? 500 : 800, i ? COR.suave : COR.marca]], 'e');
        });
        var chave = P ? c.rotulo(raiz, 1.1, 8.75, 0, [['', 42, 800, COR.marca], ['regiões têm Saúde', 15, 600], ['como assunto principal', 15, 600]]) : c.rotulo(raiz, -1, 4.75, 0, [['', 46, 800, COR.marca], ['regiões têm Saúde como assunto principal', 17, 600, COR.suave]]);
        var ps = dados.map(function (d, i) {
            var yi = piso(i), x = P ? (i % 5 - 2) * 1.6 : -7.74 + 1.72 * i, h = HM * d[2] / 8934, and = Math.max(1, Math.floor((h - .1) / AND));
            barra(raiz, W, h, W, mat(COR.predio), x, yi + .12, 0, .05);
            var im = new T3.InstancedMesh(new T3.BoxGeometry(P ? .17 : .2, .13, .04), mat(COR.claro, { roughness: .35 }), and * 12), n = 0;
            for (var r = 0; r < and; r++) for (var f = 0; f < 4; f++) for (var k = -1; k <= 1; k++) {
                M4.makeRotationY(f * Math.PI / 2);
                var p = new T3.Vector3(k * JAN, 0, W / 2 + .005).applyMatrix4(M4);
                M4.setPosition(x + p.x, yi + .12 + .16 + r * AND, p.z);
                im.setMatrixAt(n, M4); im.setColorAt(n++, apagada);
            }
            raiz.add(im);
            var v = c.rotulo(raiz, x, yi + h + .42, 0, [[num(d[2]), P ? (i ? 16 : 21) : i ? 18 : 24, d[1] === 'Saúde' ? 800 : 600, d[1] === 'Saúde' ? COR.tinta : COR.suave]]);
            c.rotulo(raiz, x, P ? yi - (d[0].indexOf(' ') > 0 ? .42 : .25) : d[0].indexOf(' ') > 0 ? -.52 : -.4, P ? .9 : 1.5, d[0].split(' ').map(function (s) { return [s, P ? 13 : 15, 600]; }));
            return { im: im, cor: new T3.Color(CORES[d[1]]), and: and, acesos: 0, v: v, i: i, saude: d[1] === 'Saúde' };
        });
        return function (ms) {
            var t = ritmo(ms, 12800, 10700), apaga = seg(t, 10800, 12000), conta = 0;
            ps.forEach(function (p) {
                var k = seg(t, 1300 + p.i * 560, 2200 + p.i * 560) * (1 - apaga), q = Math.round(k * p.and);
                if (q !== p.acesos) {
                    p.acesos = q;
                    for (var j = 0; j < p.and * 12; j++) p.im.setColorAt(j, j < q * 12 ? p.cor : apagada);
                    p.im.instanceColor.needsUpdate = true;
                }
                p.v.op = .45 + .55 * k;
                if (p.saude && k > .5) conta++;
            });
            chave.txt(0, conta + ' de 10'); chave.op = seg(t, 1500, 2100) * (1 - seg(t, 10800, 11400));
        };
    }

    /* ============ 8 · Balões que perdem altitude ============ */
    function baloes(raiz, c) {
        var dados = [['Serviço de Ouvidoria', 73, 69], ['Recomendação', 72, 68], ['Atendimento', 67, 61], ['Sistema', 78, 73], ['Resposta', 74, 72], ['Resolutividade', 36, 30]];
        var P = c.P, H = P ? 3.4 : 5.1, MAX = 90;
        function piso(i) { return P ? (i < 3 ? 7 : 1) : 0; }
        function yP(p) { return H * p / MAX; }
        (P ? [0, 3] : [0]).forEach(function (i) {
            if (P) barra(raiz, 7.8, .08, 1.5, mat(COR.pedra), 0, piso(i) - .08, 0, .2);
            (P ? [30, 60] : [30, 60, 90]).forEach(function (p) {
                por(raiz, new T3.BoxGeometry(P ? 7.6 : 16.6, .02, .02), mat(COR.cinza), 0, piso(i) + yP(p), P ? -.8 : -1.4, false);
                c.rotulo(raiz, P ? -3.95 : -8.4, piso(i) + yP(p) + (P ? .2 : 0), P ? -.8 : -1.4, [[p + '%', P ? 13 : 14, 500, COR.suave]], P ? 'e' : 'd');
            });
        });
        var bs = dados.map(function (d, i) {
            var x = P ? (i % 3 - 1) * 2.5 : -6.9 + 2.76 * i, yi = piso(i), y25 = yi + yP(d[1]), RB = P ? .5 : .55;
            var anel = por(raiz, new T3.TorusGeometry(P ? .72 : .8, .035, 8, 48), mat(COR.alerta), x, y25, 0); anel.rotation.x = Math.PI / 2;
            cil(raiz, .3, .18, mat(COR.metal), x, yi + .09, 0);
            var b = new T3.Group(); raiz.add(b);
            esf(b, RB, mat(COR.tom3, { roughness: .35 }), 0, 0, 0).scale.y = 1.16;
            por(b, new T3.ConeGeometry(.11, .16, 14), mat(COR.tom3), 0, -.69, 0);
            var fio = cil(raiz, .014, 1, mat(COR.fio), x, 0, 0);
            var val = c.rotulo(b, 0, 0, 0, [['', P ? 18 : 20, 800, COR.claro]]);
            var q = c.rotulo(raiz, x, y25 + (P ? 1.08 : 1.2), 0, [['−' + (d[1] - d[2]) + ' p.p.', P ? 22 : 29, 800, COR.alerta], ['2025: ' + d[1] + '%', 14, 600, COR.suave]]);
            c.rotulo(raiz, x, P ? yi - (i ? .38 : .55) : -.42, P ? .75 : 1, (P && !i ? ['Serviço de', 'Ouvidoria'] : [d[0]]).map(function (s) { return [s, P ? 15.5 : 16, 700]; }));
            return { d: d, x: x, b: b, fio: fio, val: val, q: q, i: i, yi: yi };
        });
        if (!P) c.rotulo(raiz, 0, -1.25, 1, [['Anel: 2025. Balão: 2026. Em 2026 responderam 17,4% menos cidadãos (−682 por indicador), o que também pesa na queda.', 14, 500, COR.suave]]);
        return function (ms) {
            var t = ritmo(ms, 13400, 10900), enche = eS(seg(t, 11200, 12700));
            bs.forEach(function (o) {
                var t0 = 1400 + o.i * 1150, k = eS(seg(t, t0 + 140, t0 + 1240)) * (1 - enche), v = lerp(o.d[1], o.d[2], k);
                var y = yP(v) + Math.sin(ms / 1400 + o.i * 1.3) * .04 + Math.sin(seg(t, t0, t0 + 140) * 3.14) * .06;
                o.b.position.set(o.x, o.yi + y, 0);
                o.b.rotation.z = Math.sin(ms / 1700 + o.i) * .05;
                o.fio.scale.y = y - .85; o.fio.position.y = o.yi + (y - .67 + .18) / 2;
                o.val.txt(0, Math.round(v) + '%');
                o.q.op = seg(t, t0 + 1200, t0 + 1700) * (1 - seg(t, 11000, 11400));
            });
        };
    }

    /* ============ 9 · Três portas: largura = participação do canal ============ */
    function portas(raiz, c) {
        var ps = [['Internet', 63.1, 65.6, '49.838', '59.178'], ['Telefone 162', 29, 27.2, '22.877', '24.481'], ['Presencial', 7.6, 6.7, '6.023', '6.067']];
        var P = c.P, X0 = P ? -3.7 : -3.6, UTIL = P ? 7 : 10.4, GAP = .7, HP = P ? 1.75 : 2.9, ES = .16;
        var forte = mat(COR.marca), leve = mat(COR.medio), fundoF = mat(COR.medio, { roughness: .8 }), fundoL = mat(COR.vao, { roughness: .8 });
        var os = ps.map(function (p, i) {
            var mm = i ? leve : forte, mf = i ? fundoL : fundoF, yi = P ? [6.05, 3.2, .35][i] : 0;
            if (P) barra(raiz, 7.8, .08, 2, mat(COR.pedra), 0, yi - .08, 0, .2);
            return {
                p: p, i: i, yi: yi,
                e: por(raiz, new T3.BoxGeometry(ES, HP, .7), mm, 0, yi + HP / 2, 0), d: por(raiz, new T3.BoxGeometry(ES, HP, .7), mm, 0, yi + HP / 2, 0),
                t: por(raiz, new T3.BoxGeometry(1, ES, .7), mm, 0, yi + HP + ES / 2, 0), f: por(raiz, new T3.BoxGeometry(1, HP, .04), mf, 0, yi + HP / 2, -.9),
                r: P ? c.rotulo(raiz, 0, yi + HP / 2 + .1, 0, [['', i ? 28 : 38, 800, i ? COR.tinta : COR.marca], [p[0], 16.5, 700], ['', 14, 500, COR.suave], ['2025: ' + dec(p[1]) + '%', 14, 500, COR.suave]], 'e') : c.rotulo(raiz, 0, HP + (i ? 1.05 : 1.35), 0, [['', i ? 22 : 56, i ? 700 : 800, i ? COR.suave : COR.marca], [p[0], i ? 16 : 21, i ? 600 : 800, i ? COR.suave : COR.tinta], ['', 14, 500, COR.suave], ['2025: ' + dec(p[1]) + '%', 14, 500, COR.suave]])
            };
        });
        var ano = c.rotulo(raiz, P ? -3.8 : -8.3, P ? 8.75 : 4.5, 0, [['2025', P ? 25 : 29, 800, COR.suave]], 'e');
        if (!P) c.rotulo(raiz, -7, 3.6, 0, [['cidadãos', 17, 600, COR.suave]]);
        var nota = P ? {} : c.rotulo(raiz, 0, -.75, 1.6, [['Em 2026, 86,8% das denúncias chegaram pela internet (em 2025, cerca de 85%)', 17, 600, COR.suave]]);
        var N = 20, PER = 2600, envs = faixa(N).map(function () { return envelope(raiz, P ? .6 : .85); });
        return function (ms) {
            var t = ritmo(ms, 12400, 10700), k = eS(seg(t, 5000, 6600)) * (1 - eS(seg(t, 11000, 12200))), x = X0;
            var tot = os.reduce(function (s, o) { return s + (o.s = lerp(o.p[1], o.p[2], k)); }, 0);
            ano.txt(0, k > .5 ? '2026' : '2025'); ano.cor(0, k > .5 ? COR.marca : COR.suave);
            os.forEach(function (o) {
                var w = UTIL * o.s / tot; o.w = w; o.cx = x + w / 2;
                o.e.position.x = x; o.d.position.x = x + w;
                o.t.scale.x = w + ES; o.f.scale.x = w; o.t.position.x = o.f.position.x = o.cx;
                o.r.p.x = P ? x + w + .4 : o.cx + (o.i === 2 ? .15 : 0);
                o.r.txt(0, dec(o.s) + '%'); o.r.txt(2, (k > .5 ? o.p[4] : o.p[3]) + ' registros');
                if (!P) x += w + GAP;
            });
            nota.op = seg(t, 7200, 8000) * (1 - seg(t, 10800, 11200));
            envs.forEach(function (e, j) {
                var f = ms + j * PER / N, ci = Math.floor(f / PER), u = (f % PER) / PER, r = sorte(j * 13 + ci * 3) * tot, i = 0;
                while (i < 2 && r > os[i].s) { r -= os[i].s; i++; }
                e.children[0].material.color.set(i ? COR.medio : COR.marca);
                var o = os[i], nasce = t - u * PER, q = eS(cl(u / .9));
                e.visible = nasce > 500 && nasce < 11000 && u < .9;
                if (P) e.position.set(o.cx + (sorte(j * 5) - .5) * o.w * lerp(1, .5, q), o.yi + lerp(.5, .85, q) + Math.sin(q * 3.14) * .3, lerp(2.4, -.6, q));
                else e.position.set(lerp(-7.6, o.cx + (sorte(j * 5) - .5) * o.w * .5, q), lerp(.6 + 2 * sorte(j + ci), 1.3, q) + Math.sin(q * 3.14) * .7,
                    lerp(2.2 * sorte(j + 4), -.6, q) + Math.sin(q * 3.14) * 1.7);
                e.rotation.set(0, Math.sin(q * 3.14) * .7, Math.sin(u * 9 + j) * .15);
            });
        };
    }

    /* ============ 10 · Cestas: erro = manifestação não resolvida ============ */
    function cestas(raiz, c) {
        var dados = [['DF Legal', '+66,4%', .664, 17.2, 11.7], ['DETRAN', '+42,5%', .425, 19.2, 14.5], ['PMDF', '+13,6%', .136, 9.4, 6.2], ['NOVACAP', '+2,0%', .02, 27.5, 19.2]];
        var P = c.P, YA = P ? 3.35 : 3.7, ano = c.rotulo(raiz, P ? 3.8 : 0, P ? 11.85 : 5.75, 0, [['2025', P ? 24 : 26, 800, COR.suave]], P ? 'd' : 'c');
        var metal = mat(COR.metal, { metalness: .3 }), LB = 3;
        var cs = dados.map(function (d, i) {
            /* em pé, cada cesta mora num grupo menor: duas fileiras de duas */
            var x = P ? 0 : -6.3 + 4.2 * i, g = raiz;
            if (P) {
                g = new T3.Group(); g.scale.setScalar(.82); g.position.set(i % 2 ? 1.98 : -1.98, i < 2 ? 7.4 : 1.55, 0); raiz.add(g);
                barra(g, 4.4, .08, 3.9, mat(COR.pedra), 0, -.08, .3, .3);
            }
            cil(g, .07, YA + .5, mat(COR.haste), x, (YA + .5) / 2, -1.15);
            por(g, new T3.BoxGeometry(2, 1.35, .1), mat(COR.leve), x, YA + .62, -.95);
            por(g, new T3.BoxGeometry(.72, .5, .03), mat(COR.claro), x, YA + .45, -.88, false);
            var aro = por(g, new T3.TorusGeometry(.52, .055, 12, 40), mat(COR.tom3), x, YA, -.3); aro.rotation.x = Math.PI / 2;
            var rede = new T3.LineSegments(new T3.EdgesGeometry(new T3.CylinderGeometry(.5, .32, .75, 12, 3, true), 1),
                new T3.LineBasicMaterial({ color: COR.metal }));
            rede.position.set(x, YA - .4, -.3); g.add(rede);
            por(g, new T3.BoxGeometry(LB, .2, .3), mat(COR.pedra), x, .1, 1.5);
            var b = por(g, new T3.BoxGeometry(1, .24, .34), mat(COR.marca), x, .12, 1.5);
            por(g, new T3.BoxGeometry(.05, .5, .42), mat(COR.tinta), x - LB / 2 + LB * d[3] / 30, .25, 1.5);
            var taxa = c.rotulo(g, x, P ? 1.3 : 1.35, 1.5, [['', P ? 31 : 44, 800, COR.marca], ['não resolvidas', P ? 14 : 16, 600, COR.suave]]);
            c.rotulo(g, x, P ? -1.02 : -.95, 1.5, P ? [[d[0], 19, 800], ['2025: ' + dec(d[3]) + '%', 14, 500, COR.suave], ['demanda ' + d[1], 15.5, 700, COR.tom2]] : [['2025: ' + dec(d[3]) + '% · 2026: ' + dec(d[4]) + '%', 14, 500, COR.suave], [d[0], 22, 800], ['demanda ' + d[1], 18, 700, COR.tom2]]);
            var bolas = faixa(6).map(function () { return esf(g, .24, mat(COR.bola, { roughness: .7 }), x, 0, 0); });
            return { d: d, x: x, aro: aro, b: b, taxa: taxa, bolas: bolas, i: i };
        });
        return function (ms) {
            var t = ritmo(ms, 12200, 10600), k = eS(seg(t, 5000, 6200)) * (1 - eS(seg(t, 10800, 11800)));
            ano.txt(0, k > .5 ? '2026' : '2025'); ano.cor(0, k > .5 ? COR.marca : COR.suave);
            cs.forEach(function (o) {
                var taxa = lerp(o.d[3], o.d[4], k), w = LB * taxa / 30, iv = 1400 / (1 + o.d[2] * (k > .5 ? 1.4 : 0)), bate = 0;
                o.taxa.txt(0, dec(taxa) + '%');
                o.b.scale.x = w; o.b.position.x = o.x - LB / 2 + w / 2;
                o.bolas.forEach(function (b, j) {
                    var f = ms + o.i * 230 + j * iv, n = Math.floor(f / (iv * 6)), u = (f % (iv * 6)) / 1200;
                    b.visible = t > 600 && t < 10700 && u < 1;
                    if (!b.visible) return;
                    var erra = sorte(o.i * 97 + j * 11 + n * 7) * 100 < taxa, lado = sorte(j + n) - .5;
                    if (u < .62) {
                        var q = u / .62;
                        b.position.set(o.x + lerp(lado * 1.6, erra ? .5 : 0, q), lerp(2.1, YA + .15, q) + Math.sin(q * 3.14) * 1.15, lerp(2.6, -.3, q));
                    } else {
                        var r = (u - .62) / .38;
                        if (erra) { b.position.set(o.x + .5 + r * 1.2, YA + .15 + Math.sin(r * 3.14) * .5 - r * r * 2.2, -.3 + r * 1.2); if (r < .2) bate = 1; }
                        else b.position.set(o.x, YA + .15 - r * 1.5, -.3);
                    }
                    b.rotation.x = -u * 9;
                });
                o.aro.scale.setScalar(1 + .06 * bate);
            });
        };
    }

    /* ============ 11 · Termômetros contra a média da rede ============ */
    function termos(raiz, c) {
        var dados = [['CAESB', 8.4, 13.6, '+7,0 p.p. não resolvidas'], ['FEPECS', 9, 17.8, 'prazo quase dobrou'], ['Riacho Fundo II', 9, 15.4, 'Administração Regional'],
            ['ADASA', 10, 13.8, '+3,8 dias'], ['DER', 8.6, 11.8, '+3,2 dias']];
        var P = c.P, YB = 1.05, H = P ? 5.7 : 4.6, XG = -3.9;      /* em pé, os termômetros deitam: um por linha */
        function yD(v) { return YB + H * v / 20; }
        if (P) {
            por(raiz, new T3.BoxGeometry(.03, 9.7, 1.5), vidro(COR.medio, .35), XG + yD(9.7), 5.25, 0, false);
            c.rotulo(raiz, XG + yD(9.7), 10.4, 0, [['média da rede: 9,7 dias', 14.5, 700]]);
            [0, 5, 10, 15, 20].forEach(function (v) { c.rotulo(raiz, XG + yD(v), .22, 0, [[v + (v ? '' : ' dias'), 13, 500, COR.suave]]); });
        } else por(raiz, new T3.BoxGeometry(16.6, .03, 2.6), vidro(COR.medio, .25), 0, yD(9.7), 0, false);
        if (!P) c.rotulo(raiz, -8.3, yD(9.7) + .45, 0, [['média da rede', 14, 500, COR.suave], ['9,7 dias', 15, 700]], 'e');
        var ts = dados.map(function (d, i) {
            var x = P ? 0 : -5.6 + 3.1 * i, yl = 8.35 - i * 1.88, g = raiz;
            if (P) { g = new T3.Group(); g.rotation.z = -Math.PI / 2; g.position.set(XG, yl, 0); g.scale.set(.85, 1, .85); raiz.add(g); }
            var m = mat(COR.medio, { roughness: .35 });
            por(g, new T3.CapsuleGeometry(.34, H, 8, 24), vidro(null, .24), x, YB + H / 2, 0);
            esf(g, .56, m, x, .62, 0);
            var merc = por(g, new T3.CylinderGeometry(.19, .19, 1, 22), m, x, 0, 0);
            /* o que passou de 2025 fica no tom forte: é o que esquentou */
            var alem = por(g, new T3.CylinderGeometry(.2, .2, 1, 22), mat(COR.alerta, { roughness: .35 }), x, 0, 0);
            var anel = por(g, new T3.TorusGeometry(.4, .035, 8, 36), mat(COR.tinta), x, yD(d[1]), 0); anel.rotation.x = Math.PI / 2;
            [0, 5, 10, 15, 20].forEach(function (v) {
                por(g, new T3.BoxGeometry(.18, .025, .03), mat(COR.metal), x + .5, yD(v), 0, false);
                if (!i && !P) c.rotulo(raiz, x + .68, yD(v), 0, [[v + ' d', 13, 500, COR.suave]], 'e');
            });
            if (P) c.rotulo(raiz, -3.85, yl + .88, 0, [[d[0], 16.5, 800], [d[3], 13.5, 500, COR.suave]], 'e');
            var r = P ? c.rotulo(raiz, 3.85, yl + .88, 0, [['', 21, 800], ['2025: ' + dec(d[1]) + ' dias', 13.5, 500, COR.suave]], 'd') : c.rotulo(raiz, x, -.85, 1, [['', 32, 800], [d[0], 18, 700], ['2025: ' + dec(d[1]) + ' dias', 14, 500, COR.suave], [d[3], 14, 500, COR.suave]]);
            return { d: d, x: x, alem: alem, merc: merc, r: r, i: i };
        });
        if (!P) c.rotulo(raiz, 0, -1.98, 1, [['Anel: 2025. E 6 das 10 Administrações Regionais mais demandadas responderam acima de 10 dias.', 15, 500, COR.suave]]);
        return function (ms) {
            var t = ritmo(ms, 12600, 10500), esfria = eS(seg(t, 10600, 12000));
            ts.forEach(function (o) {
                var k = eS(seg(t, 1000 + o.i * 1300, 2100 + o.i * 1300)) * (1 - esfria), v = lerp(o.d[1], o.d[2], k);
                var y = yD(v + Math.sin(ms / 700 + o.i) * .08 * k), q = cl((v - 9.7) / 2);
                var y25 = yD(o.d[1]), yb = Math.min(y, y25);
                o.merc.scale.y = yb - .7; o.merc.position.y = (yb + .7) / 2;
                o.alem.visible = y - y25 > .02; o.alem.scale.y = Math.max(.02, y - y25); o.alem.position.y = (y + y25) / 2;
                o.r.txt(0, dec(v) + ' dias'); o.r.cor(0, q > .5 ? COR.alerta : COR.tinta);
            });
        };
    }

    /* ============ 12 · Sete picos: linha 3D com projeções animadas ============ */
    function sismo(base, c) {
        /* em pé, o tempo desce e os picos apontam para a direita, com o texto na ponta */
        var P = c.P, raiz = base;
        if (P) { raiz = new T3.Group(); raiz.rotation.z = -Math.PI / 2; raiz.position.set(-3.75, 5.15, 0); base.add(raiz); }
        /* linha 3D com projeções: cada pico projeta tracejados para o piso
           (a semana) e para a parede do fundo (a altura) */
        var X0 = P ? -4.75 : -7.6, X1 = -X0, PISO = .1, AMP = P ? 3 : 4.95, ZL = P ? .6 : 1.1, ZP = P ? -1.2 : -2.1, LG = P ? 9.9 : 16.4, ORD = [3, 5, 7, 8, 11, 12, 14];
        function xS(s) { if (P) return X0 + (X1 - X0) * [.4, 1.5, 2.68, 3.62, 4.56, 5.5, 6.44][ORD.indexOf(s)] / 7; return X0 + (X1 - X0) * (s - .5) / 14; }
        function alt(v) { return PISO + AMP * Math.sqrt(v / 268); }
        var picos = [[3, 35, 'Obra em área pública comercial', '13 a 19 jul', 4.1], [5, 268, 'Fiscalização em estabelecimento comercial', '27 jul a 2 ago', 0],
            [7, 23, 'Coagulopatias hereditárias', '10 a 16 ago', 4], [8, 19, 'Faixas de publicidade|irregular', '17 a 23 ago', 2.97, .3],
            [11, 19, 'Feiras agrícolas', '7 a 13 set', 4.75], [12, 17, 'Construção irregular|em área pública', '14 a 20 set', 3.3, .25], [14, 30, 'Visitação no zoológico', '28 set a 4 out', 4.3]];
        function yL(x) {
            var y = PISO + .16;
            picos.forEach(function (p) { var dx = (x - xS(p[0])) / .27; y = Math.max(y, PISO + .16 + (alt(p[1]) - PISO - .16) * Math.exp(-dx * dx)); });
            return y;
        }

        /* piso, parede e grade */
        barra(raiz, LG, .1, P ? 2.6 : 4.4, mat(COR.piso), 0, 0, -.05, .12);
        por(raiz, new T3.PlaneGeometry(LG, P ? 3.4 : 5.4), vidro(COR.marca, .07), 0, PISO + (P ? 1.7 : 2.7), ZP, false);
        if (!P) faixa(13).forEach(function (i) { por(raiz, new T3.BoxGeometry(.02, .01, 4.1), mat(COR.cinza), X0 + (i + 1) * (X1 - X0) / 14, PISO + .008, -.05, false); });
        [25, 100, 250].forEach(function (v) {
            por(raiz, new T3.BoxGeometry(LG, .014, .014), mat(COR.cinza), 0, alt(v), ZP, false);
            if (!P) c.rotulo(raiz, P ? X1 + .4 : -8.35, alt(v), ZP, [[String(v), 14, 600, COR.suave]], P ? 'c' : 'd');
        });

        /* a linha, a cortina sob ela e a sombra projetada na parede */
        var N = 1100, RAD = 8;
        function tubo(z, r, m) {
            var cv = new T3.Curve();
            cv.getPoint = function (u, alvo) { var x = lerp(X0, X1, u); return (alvo || new T3.Vector3()).set(x, yL(x), z); };
            cv.getPointAt = cv.getPoint; cv.getTangentAt = cv.getTangent;
            var g = new T3.TubeGeometry(cv, N, r, RAD);
            por(raiz, g, m, 0, 0, 0, z === ZL).frustumCulled = false;
            return g;
        }
        var linha = tubo(ZL, .06, mat(COR.medio, { roughness: .45 }));
        var eco = tubo(ZP + .03, .025, mat(COR.medio, { transparent: true, opacity: .55 }));
        var pos = [], idx = [];
        for (var i = 0; i <= N; i++) {
            var x = lerp(X0, X1, i / N);
            pos.push(x, yL(x), ZL, x, PISO + .01, ZL);
            if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        var cortina = new T3.BufferGeometry();
        cortina.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
        cortina.setIndex(idx);
        por(raiz, cortina, new T3.MeshBasicMaterial({ color: COR.marca, transparent: true, opacity: .13, side: T3.DoubleSide, depthWrite: false }), 0, 0, 0, false).frustumCulled = false;

        /* tracejado que corre de a para b; k = quanto já foi projetado */
        function projecao(a, b, m) {
            var dir = b.clone().sub(a), L = dir.length(), n = Math.max(3, Math.round(L / .27)), passo = L / n;
            var g = new T3.Group(); raiz.add(g);
            g.position.copy(a); g.quaternion.setFromUnitVectors(new T3.Vector3(0, 0, 1), dir.normalize());
            var geo = new T3.BoxGeometry(.04, .04, 1), ts = faixa(n + 1).map(function () { return por(g, geo, m, 0, 0, 0, false); });
            return function (k, fase) {
                g.visible = k > 0;
                if (!g.visible) return;
                ts.forEach(function (o, j) {
                    var ini = (j - 1 + fase % 1) * passo, de = Math.max(0, ini), ate = Math.min(L * k, ini + passo * .58);
                    o.visible = ate - de > .005;
                    if (o.visible) { o.scale.z = ate - de; o.position.z = (de + ate) / 2; }
                });
            };
        }

        var ps = picos.map(function (p) {
            var px = xS(p[0]), y = alt(p[1]), forte = p[1] > 100, fim = p[0] === 14;
            var cor = forte ? COR.marca : COR.tom2, m = mat(cor);
            var no = esf(raiz, forte ? .24 : .17, mat(cor, { roughness: .25 }), px, y, ZL);
            var alvoP = por(raiz, new T3.RingGeometry(.13, .19, 32), new T3.MeshBasicMaterial({ color: cor, transparent: true, side: T3.DoubleSide }), px, PISO + .025, ZL, false);
            alvoP.rotation.x = -Math.PI / 2;
            var onda = por(raiz, new T3.RingGeometry(.17, .2, 32), new T3.MeshBasicMaterial({ color: cor, transparent: true, side: T3.DoubleSide, depthWrite: false }), px, PISO + .02, ZL, false);
            onda.rotation.x = -Math.PI / 2;
            var alvoF = esf(raiz, .08, m, px, y, ZP + .04);
            var r = P ? c.rotulo(raiz, px, y + .4, ZL, forte ? [['268 registros', 25, 800, COR.marca], ['Fiscalização em', 14.5, 700], ['estabelecimento comercial', 14.5, 700], [p[3], 13.5, 500, COR.suave]]
                : [[p[1] + ' registros', 16.5, 800], [p[2].replace('|', ' '), 14, 600], [p[3], 13, 500, COR.suave]], 'e') : c.rotulo(raiz, forte ? px + .45 : fim ? px + .5 : px + (p[5] || 0), forte ? y + .14 : p[4], ZL,
                [[p[1] + ' registros', forte ? 38 : 19, 800, forte ? COR.marca : COR.tinta]].concat(p[2].split('|').map(function (s) { return [s, 14, 600]; }), [[p[3], 14, 500, COR.suave]]), forte ? 'e' : fim ? 'd' : 'c');
            var h = p[4] - .5 - y - .2, haste = P || forte || h < .1 ? null : cil(raiz, .012, h, mat(COR.metal), px, y + .2 + h / 2, ZL);
            var A = new T3.Vector3(px, y, ZL);
            return {
                x: px, r: r, no: no, haste: haste, alvoP: alvoP, alvoF: alvoF, onda: onda,
                piso: projecao(A, new T3.Vector3(px, PISO, ZL), m), fundo: projecao(A, new T3.Vector3(px, y, ZP), m),
                eixo: forte && !P ? projecao(new T3.Vector3(px, y, ZP + .03), new T3.Vector3(P ? X0 - .15 : -8.2, y, ZP + .03), m) : null
            };
        });
        var ponta = esf(raiz, .15, mat(COR.marca, { roughness: .25 }), 0, 0, 0);
        if (!P) [['julho', 1, 5], ['agosto', 6, 9], ['setembro', 10, 14]].forEach(function (m) {
            c.rotulo(raiz, (xS(m[1]) + xS(m[2])) / 2, -.35, 2.3, [[m[0], 18, 700, COR.suave]]);
        });
        if (!P) c.rotulo(raiz, 0, -1.1, 2.3, [['Registros na semana do pico. Escala comprimida para os picos menores aparecerem.', 14, 500, COR.suave]]);

        return function (ms) {
            var t = ritmo(ms, 13000, 11900), k = seg(t, 800, 9800), sai = eS(seg(t, 12000, 12800)), xa = lerp(X0, X1, k);
            var de = Math.floor(N * sai), qt = Math.max(0, Math.floor(N * k) - de);
            linha.setDrawRange(de * RAD * 6, qt * RAD * 6);
            eco.setDrawRange(de * RAD * 6, qt * RAD * 6);
            cortina.setDrawRange(de * 6, qt * 6);
            ponta.position.set(xa, yL(xa), ZL); ponta.visible = k > 0 && k < 1;
            ps.forEach(function (p, i) {
                /* o tempo de projeção conta a partir da passagem da linha */
                var q = t - 800 - 9000 * (p.x - X0) / (X1 - X0), vivo = 1 - seg(sai, 0, .5), fase = ms / 900;
                var s = eO(seg(q, 0, 350)) * vivo, a = eO(seg(q, 150, 900)) * vivo, b = eO(seg(q, 350, 1100)) * vivo;
                p.no.visible = s > .01; p.no.scale.setScalar(Math.max(s, .01) * (1 + .07 * Math.sin(ms / 420 + i)));
                p.piso(a, fase); p.fundo(b, fase);
                if (p.eixo) p.eixo(eO(seg(q, 1000, 2000)) * vivo, fase);
                p.alvoP.visible = p.onda.visible = a > .97;
                p.alvoF.visible = b > .97;
                var o = (ms / 2200 + i * .19) % 1;
                p.onda.scale.setScalar(1 + o * 1.8); p.onda.material.opacity = .6 * (1 - o);
                p.r.op = seg(q, 200, 700) * vivo;
                if (p.haste) p.haste.visible = p.r.op > .5;
            });
        };
    }

    /* ============ 13 · Galeria: cada entrega é um objeto num pedestal ============ */
    function galeria(raiz, c) {
        var branco = mat(COR.papel), azul = mat(COR.marca), az2 = mat(COR.tom2), az3 = mat(COR.tom3), med = mat(COR.medio), ouro = mat(COR.ouro, { roughness: .32, metalness: .35 });
        function bloco(p, w, h, d, m, x, y, z) { return por(p, new T3.BoxGeometry(w, h, d), m, x, y, z); }
        function estrela(p, r, m, x, y, z) {
            var s = new T3.Shape();
            faixa(10).forEach(function (i) { var a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); });
            var g = new T3.ExtrudeGeometry(s, { depth: .09, bevelEnabled: false }); g.translate(0, 0, -.045);
            return por(p, g, m, x, y, z);
        }
        /* cada função monta o objeto e devolve o movimento perpétuo dele */
        function mesa(p) {
            cil(p, .42, .07, branco, 0, .48, 0); cil(p, .09, .45, med, 0, .23, 0);
            faixa(7).forEach(function (i) {
                var a = i * Math.PI * 2 / 7, x = Math.cos(a) * .66, z = Math.sin(a) * .66, m = [azul, az3, med][i % 3];
                por(p, new T3.CapsuleGeometry(.12, .3, 6, 14), m, x, .28, z); esf(p, .115, m, x, .72, z);
            });
            return function (ms) { p.rotation.y = ms / 5200; };
        }
        function jornal(p) {
            [-.07, 0].forEach(function (z, i) { bloco(p, 1, 1.3, .035, i ? branco : med, i ? 0 : .09, .72 + (i ? 0 : .05), z); });
            bloco(p, .84, .17, .02, azul, 0, 1.21, .025); bloco(p, .38, .36, .02, az3, -.23, .86, .025);
            faixa(4).forEach(function (i) { bloco(p, .38, .035, .02, med, .23, 1.01 - i * .1, .025); });
            faixa(5).forEach(function (i) { bloco(p, i === 4 ? .5 : .84, .035, .02, med, i === 4 ? -.17 : 0, .56 - i * .1, .025); });
            p.children.forEach(function (o) { o.castShadow = o.geometry.parameters.height > 1; });
            return function (ms) { p.rotation.y = Math.sin(ms / 1500) * .4; p.rotation.x = -.08; };
        }
        function notebook(p) {
            bloco(p, 1.4, .07, .85, med, 0, .1, .2); bloco(p, 1.2, .015, .42, az2, 0, .142, .1);
            var t = new T3.Group(); t.position.set(0, .13, -.22); t.rotation.x = -.22; p.add(t);
            bloco(t, 1.4, .95, .06, med, 0, .48, 0); bloco(t, 1.28, .83, .02, azul, 0, .48, .035);
            var ls = faixa(5).map(function (i) { var w = [.62, .85, .5, .74, .4][i], g = new T3.BoxGeometry(w, .055, .015); g.translate(w / 2, 0, 0); return por(t, g, i % 2 ? med : branco, -.5 + (i % 3) * .08, .78 - i * .145, .055, false); });
            return function (ms) {
                p.rotation.y = Math.sin(ms / 1700 + 1) * .38;
                var u = (ms / 900) % 8;                      /* o código é digitado sem parar */
                ls.forEach(function (l, i) { var q = u > 7.4 ? 0 : cl(u - i); l.visible = q > .02; l.scale.x = Math.max(.02, q); });
            };
        }
        function palquinho(p) {
            cil(p, .8, .1, branco, 0, .06, 0); bloco(p, 1.4, 1.2, .04, med, 0, .72, -.3);
            [-1, 1].forEach(function (l) { faixa(3).forEach(function (i) { cil(p, .085, 1.15, az2, l * (.66 - i * .13), .7, -.2); }); });
            bloco(p, 1.56, .2, .22, azul, 0, 1.34, -.2);
            var e = estrela(p, .34, ouro, 0, .72, .05);
            return function (ms) { p.rotation.y = Math.sin(ms / 1600 + 2) * .34; e.rotation.y = ms / 1100; e.position.y = .72 + Math.sin(ms / 700) * .04; };
        }
        function taca(p) {
            bloco(p, .72, .24, .72, azul, 0, .12, 0); bloco(p, .44, .11, .74, branco, 0, .12, 0); cil(p, .24, .06, ouro, 0, .27, 0); cil(p, .06, .34, ouro, 0, .45, 0);
            var perfil = [[.05, 0], [.2, .05], [.36, .22], [.43, .46], [.46, .72], [.42, .72], [.38, .46], [.05, .12]].map(function (q) { return new T3.Vector2(q[0], q[1]); });
            por(p, new T3.LatheGeometry(perfil, 40), mat(COR.ouro, { roughness: .32, metalness: .35, side: T3.DoubleSide }), 0, .6, 0);
            [-1, 1].forEach(function (l) { var a = por(p, new T3.TorusGeometry(.2, .04, 10, 26, Math.PI), ouro, l * .4, 1.03, 0); a.rotation.z = -l * Math.PI / 2; });
            return function (ms) { p.rotation.y = ms / 2300; };
        }

        var P = c.P, ALT = P ? .4 : 1.15, ESC = P ? 1.12 : 1.55, RP = P ? .78 : 1;
        /* em pé: um tema por fileira */
        var LUG = [[-1.95, 9.95], [1.95, 9.95], [-1.95, 5.6], [-1.95, 2.15], [1.95, 2.15]];
        var itens = [
            [-6.7, mesa, '1ª Reunião-Geral', 'da Rede SIGO', 'diretrizes e|resultados alinhados'],
            [-3.5, jornal, 'A Voz da Rede', 'informativo da Rede SIGO', 'notícias e|boas práticas'],
            [0, notebook, 'Hackathon', 'Desafio Participa DF', 'soluções para a|participação social'],
            [3.5, palquinho, 'Ouvidoria Day', 'A Ouvidoria em Cena', '10º Prêmio|Melhores Práticas'],
            [6.7, taca, 'Prêmio RENOUV', 'Projeto Decisão Ágil', 'infográfico da Ouvidoria|para a gestão']];
        var claro = new T3.Color(COR.leve), cheio = new T3.Color(COR.tom3);
        var os = itens.map(function (d, i) {
            var m = mat(COR.leve), ped = new T3.Group(); ped.position.x = P ? LUG[i][0] : d[0]; ped.position.y = P ? LUG[i][1] : 0; raiz.add(ped);
            var fuste = por(ped, new T3.CylinderGeometry(1.14 * RP, 1.24 * RP, ALT, 48), m, 0, ALT / 2, 0);
            var tampo = cil(ped, 1.3 * RP, .1, branco, 0, ALT + .05, 0);
            var g = new T3.Group(); ped.add(g);
            var luz = por(ped, new T3.RingGeometry(1.3 * RP, 1.37 * RP, 56), new T3.MeshBasicMaterial({ color: COR.tom3, transparent: true, side: T3.DoubleSide, depthWrite: false }), 0, .02, 0, false);
            luz.rotation.x = -Math.PI / 2;
            var lado = P && i === 2;
            var r = c.rotulo(raiz, P ? (lado ? -.45 : LUG[i][0]) : d[0], P ? LUG[i][1] + (lado ? .85 : -1.08) : -.75, P ? .4 : 1.2, [[d[2], P ? 18 : 21, 800], [d[3], P ? 14 : 15, 600]].concat(d[4].split('|').map(function (s) { return [s, P ? 13.5 : 14, 500, COR.suave]; })), lado ? 'e' : 'c');
            return { m: m, ped: ped, fuste: fuste, tampo: tampo, g: g, anda: d[1](g), luz: luz, r: r, i: i };
        });
        /* os três temas do subtítulo organizam a galeria */
        var gs = [['Rede fortalecida', -5.1, 5.4, 0], ['Inovação', 0, 2.4, 2], ['Reconhecimento', 5.1, 5.4, 3]].map(function (q, i) {
            var yt = P ? [12.55, 7.75, 4.75][i] : 4.75;
            return {
                r: c.rotulo(raiz, P ? -3.8 : q[1], yt, 0, [[q[0], P ? 20 : 30, 800, COR.marca]], P ? 'e' : 'c'), i: q[3], w: P ? 7.6 : q[2],
                b: por(raiz, new T3.BoxGeometry(1, P ? .03 : .05, P ? .03 : .05), azul, P ? 0 : q[1], yt - (P ? .33 : .45), 0, false)
            };
        });
        return function (ms) {
            var t = ritmo(ms, 12800, 10900), some = 1 - eS(seg(t, 11200, 12500));
            os.forEach(function (o) {
                var t0 = 700 + o.i * 1750, sobe = eO(seg(t, t0, t0 + 800)) * some, k = seg(t, t0 + 500, t0 + 1300);
                var pop = k <= 0 ? 0 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);     /* chega e assenta */
                o.ped.visible = sobe > .01;
                o.fuste.scale.y = Math.max(.01, sobe); o.fuste.position.y = ALT * sobe / 2; o.tampo.position.y = ALT * sobe + .05;
                o.g.visible = k > 0; o.g.scale.setScalar(Math.max(.01, ESC * pop * some)); o.g.position.y = ALT * sobe + .1;
                o.m.color.copy(claro).lerp(cheio, k);
                o.anda(ms);
                var u = (ms / 2600 + o.i * .2) % 1; o.luz.scale.setScalar(1 + u * .2); o.luz.material.opacity = .5 * (1 - u) * k * some;
                o.r.op = seg(t, t0 + 800, t0 + 1400) * (1 - seg(t, 11000, 11500));
            });
            gs.forEach(function (q) {
                var t0 = 700 + q.i * 1750, k = eS(seg(t, t0 + 200, t0 + 1300)) * some;
                q.r.op = seg(t, t0 + 200, t0 + 900) * (1 - seg(t, 11000, 11500));
                q.b.visible = k > .01; q.b.scale.x = Math.max(.01, q.w * k);
            });
        };
    }

    /* ============ 14 · Rota com três decisões ============ */
    function rota(raiz, c) {
        var ps = [[-5.4, 'Monitorar de perto', 'SES, DF Legal, SEE e DETRAN', 'concentram a alta da demanda', 3], [0, 'Levar boas práticas', 'de DF Legal, DETRAN, PMDF', 'e NOVACAP aos órgãos em alerta', 3.75],
            [5.4, 'Ampliar a pesquisa', 'contatar o cidadão logo', 'após a resposta', 4.5]];
        var P = c.P, YP = [8.3, 5.6, 2.9], NX = -3.15;
        var Z = P ? 0 : -1.2, curva = new T3.CatmullRomCurve3(P ? [[-3.6, 9.8], [NX, 8.3], [-3.55, 6.95], [NX, 5.6], [-2.8, 4.25], [NX, 2.9], [-3.2, .7]].map(function (p) { return new T3.Vector3(p[0], p[1], 0); }) : [[-8.4, 2.5], [-7, 2.6], [-5.4, 3], [-2.7, 3.15], [0, 3.75], [2.7, 3.95], [5.4, 4.5], [7, 4.75], [8.2, 5.2]]
            .map(function (p, i) { return new T3.Vector3(p[0], p[1], Z + Math.sin(i * 1.5) * (i % 2 ? .5 : 0)); }));
        por(raiz, new T3.TubeGeometry(curva, 160, .06, 8), mat(COR.cinza), 0, 0, 0);
        var gt = new T3.TubeGeometry(curva, 300, .11, 10);
        por(raiz, gt, mat(COR.medio), 0, 0, 0).frustumCulled = false;
        /* parâmetro (por comprimento) mais próximo de cada parada */
        var Ls = ps.map(function (p, i) {
            var m = 0, d = 1e9;
            for (var u = 0; u <= 1; u += .002) { var at = curva.getPointAt(u), q = P ? Math.abs(at.y - YP[i]) : Math.abs(at.x - p[0]); if (q < d) { d = q; m = u; } }
            return m;
        }).concat([1]);
        var fim = curva.getPointAt(1);
        cil(raiz, .04, 1, mat(COR.tinta), fim.x, fim.y + (P ? .2 : .5), fim.z);
        var band = por(raiz, new T3.BoxGeometry(.7, .4, .04), mat(COR.apoio), fim.x + .37, fim.y + (P ? .5 : .78), fim.z);
        c.rotulo(raiz, fim.x + (P ? 1 : -.25), fim.y + (P ? .4 : .65), fim.z, [['4º trimestre', 17, 700, COR.apoio]], P ? 'e' : 'd');
        var apag = new T3.Color(COR.rota), acesa = new T3.Color(COR.marca);
        var cs = ps.map(function (p, i) {
            var m = mat(COR.rota), mp = mat(COR.rota, { roughness: .3 });
            var nx = P ? NX : p[0], ny = P ? YP[i] : p[4];
            if (P) barra(raiz, 5.95, 2.1, .6, m, .92, ny - 1.05, 0, .14);
            else barra(raiz, 5, 1.75, .9, m, p[0], .02, .9, .14);
            if (!P) cil(raiz, .045, p[4] - 1.8, mat(COR.metal), p[0], (p[4] + 1.75) / 2, Z);
            esf(raiz, .42, mp, nx, ny, Z);
            var n = c.rotulo(raiz, nx, ny, Z, [[String(i + 1), 19, 800]]);
            var r = P ? c.rotulo(raiz, .92, ny, .32, [[p[1], 21, 800], [p[2], 15, 600], [p[3], 15, 600]]) : c.rotulo(raiz, p[0], .9, 1.36, [[(i + 1) + '. ' + p[1], 27, 800], [p[2], 16, 600], [p[3], 16, 600]]);
            return { m: m, mp: mp, n: n, r: r, k: 0 };
        });
        var marc = esf(raiz, .22, mat(COR.apoio, { roughness: .25 }), 0, 0, 0);
        var tr = [[800, 2600, 0, Ls[0]], [3900, 5600, Ls[0], Ls[1]], [6900, 8600, Ls[1], Ls[2]], [9900, 10900, Ls[2], 1]];
        return function (ms) {
            var t = ritmo(ms, 13000, 12000), L = 0, some = seg(t, 12100, 12800);
            tr.forEach(function (q) { if (t >= q[0]) L = lerp(q[2], q[3], eS(seg(t, q[0], q[1]))); });
            L *= 1 - eS(some);
            gt.setDrawRange(0, Math.floor(300 * L) * 60);
            curva.getPointAt(cl(L), marc.position); marc.position.z += .5; if (P) { marc.position.x += .62; marc.position.y += Math.sin(ms / 300) * .05; } else marc.position.y += .62 + Math.sin(ms / 300) * .05;
            band.rotation.y = Math.sin(ms / 500) * .25;
            cs.forEach(function (o, i) {
                o.k += ((L >= Ls[i] - .004 ? 1 : 0) - o.k) * .1;
                o.m.color.copy(apag).lerp(acesa, o.k); o.mp.color.copy(o.m.color);
                var cor = o.k > .5 ? COR.claro : COR.tinta;
                o.n.cor(0, cor); o.r.cor(0, cor); o.r.cor(1, cor); o.r.cor(2, cor);
            });
        };
    }

    var capa = { chao: false, pos: [0, 0, 17], alvo: [0, 0, 0], desce: 0, balanco: .12 };
    cena('bg-capa', capa, esferas);
    cena('st-vozes', { cel: 10.6 }, vozes);
    cena('st-painel', { cel: 10.8, balanco: .13 }, tanques);
    cena('st-horta', { cel: 11.4, balanco: .16 }, horta);
    cena('st-esteira', { cel: 10, balanco: .13, alvo: [0, 2.2, 0] }, esteira);
    cena('st-filas', { cel: 11.5, balanco: .13, pos: [0, 6.4, 17] }, filas);
    cena('st-cidade', { cel: 10, balanco: .2 }, cidade);
    cena('st-sopa', { cel: 11.7, balanco: .13, alvo: [0, 2.4, 0] }, baloes);
    cena('st-portas', { cel: 9.3, balanco: .13 }, portas);
    cena('st-cesta', { cel: 12.2, balanco: .13, alvo: [0, 2.3, 0] }, cestas);
    cena('st-termo', { cel: 10.8, balanco: .13, alvo: [0, 2.1, 0] }, termos);
    cena('st-sismo', { cel: 10.3, balanco: .13, pos: [-3.6, 6.6, 16.6], alvo: [0, 2.5, 0] }, sismo);
    cena('st-muro', { cel: 12.9, balanco: .12, alvo: [0, 2.1, 0] }, galeria);
    cena('st-rota', { cel: 10.2, balanco: .1 }, rota);
    cena('bg-fim', capa, esferas);
    requestAnimationFrame(laco);
})();

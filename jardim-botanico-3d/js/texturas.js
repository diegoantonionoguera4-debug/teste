// Texturas procedurais v3 (Jardim Botânico): albedo + altura + roughness
// gerados 100% em código, sem nenhum asset de terceiro e sem tocar no
// GLB (que não traz UVs — a amostragem continua triplanar em espaço de
// mundo, em realismo.js). Este módulo é JS puro (sem THREE, sem DOM):
// devolve arrays RGBA, então o mesmo código roda no navegador e no Node
// (contact sheet de conferência em scripts/gerar-texturas-v3.mjs).
//
// Cada receita pinta três canais ao mesmo tempo:
//   albedo  (RGBA; alfa vira máscara em flor/carpa e sujeira no vidro)
//   altura  (Float32 -> normal map em gerarTextura)
//   roughness (Float32 -> canal alfa da textura de detalhe)
// Tudo tileável por construção: ruído com wrap, formas desenhadas com
// cópias deslocadas de ±tamanho e padrões com período que divide a tela.

// ------------------------------------------------------------- utilidades
function rngSemeado(semente) {
  let s = semente >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const cacheHex = new Map();
function hex(cor) {
  let v = cacheHex.get(cor);
  if (!v) {
    v = [
      parseInt(cor.slice(1, 3), 16),
      parseInt(cor.slice(3, 5), 16),
      parseInt(cor.slice(5, 7), 16),
    ];
    cacheHex.set(cor, v);
  }
  return v;
}
function mistura(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
function variar(cor, rand, forca = 0.16) {
  const f = 1 + (rand() - 0.5) * 2 * forca;
  return [cor[0] * f, cor[1] * f, cor[2] * f];
}
function escolher(rand, lista) {
  return lista[Math.floor(rand() * lista.length) % lista.length];
}

// ------------------------------------------------- ruído tileável (cache)
// Campos de fbm reusados por todas as receitas do mesmo tamanho: gerar
// fbm por textura custaria ~30 ms cada; com cache são 3 campos por tamanho.
const cacheCampos = new Map();
function lattice(n, semente) {
  const rand = rngSemeado(semente);
  const grade = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) grade[i] = rand();
  return grade;
}
function amostrarGrade(grade, n, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const p = (a, b) => grade[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
  return (
    p(xi, yi) * (1 - u) * (1 - v) + p(xi + 1, yi) * u * (1 - v) +
    p(xi, yi + 1) * (1 - u) * v + p(xi + 1, yi + 1) * u * v
  );
}
function campoFbm(tamanho, variante) {
  const chave = `${tamanho}:${variante}`;
  if (cacheCampos.has(chave)) return cacheCampos.get(chave);
  const bases = [4, 9, 23];
  const base = bases[variante % bases.length];
  const oitavas = 4;
  const grades = [];
  for (let o = 0; o < oitavas; o++) {
    grades.push(lattice(base * 2 ** o, 1000 + variante * 7919 + o * 104729));
  }
  const saida = new Float32Array(tamanho * tamanho);
  // índices/pesos horizontais pré-computados por oitava (o laço interno
  // vira só aritmética sobre arrays — gerar campo 384 cai de ~150 p/ ~25 ms)
  const eixos = grades.map((grade, o) => {
    const n = base * 2 ** o;
    const xi = new Int32Array(tamanho), u = new Float32Array(tamanho);
    for (let x = 0; x < tamanho; x++) {
      const fx = (x / tamanho) * n;
      xi[x] = Math.floor(fx);
      const xf = fx - xi[x];
      u[x] = xf * xf * (3 - 2 * xf);
    }
    return { grade, n, xi, u, amp: 0.55 ** (o + 1) };
  });
  let total = 0;
  for (const e of eixos) total += e.amp;
  for (let y = 0; y < tamanho; y++) {
    const linha = y * tamanho;
    for (const e of eixos) {
      const fy = (y / tamanho) * e.n;
      const yi = Math.floor(fy), yf = fy - yi;
      const v = yf * yf * (3 - 2 * yf);
      const r0 = (((yi % e.n) + e.n) % e.n) * e.n;
      const r1 = ((((yi + 1) % e.n) + e.n) % e.n) * e.n;
      const g = e.grade, amp = e.amp / total;
      for (let x = 0; x < tamanho; x++) {
        const x0 = ((e.xi[x] % e.n) + e.n) % e.n;
        const x1 = x0 + 1 === e.n ? 0 : x0 + 1;
        const u = e.u[x];
        saida[linha + x] += amp * (
          g[r0 + x0] * (1 - u) * (1 - v) + g[r0 + x1] * u * (1 - v) +
          g[r1 + x0] * (1 - u) * v + g[r1 + x1] * u * v);
      }
    }
  }
  cacheCampos.set(chave, saida);
  return saida;
}

// ------------------------------------------------------------ tela raster
class Tela {
  constructor(tamanho, semente) {
    this.n = tamanho;
    this.rand = rngSemeado(semente);
    this.albedo = new Uint8ClampedArray(tamanho * tamanho * 4);
    this.altura = new Float32Array(tamanho * tamanho);
    this.rough = new Float32Array(tamanho * tamanho).fill(0.9);
    this.campos = [campoFbm(tamanho, 0), campoFbm(tamanho, 1), campoFbm(tamanho, 2)];
    this.desloc = [0, tamanho >> 2, tamanho >> 1];
  }
  ruido(variante, x, y) {
    const n = this.n;
    const d = this.desloc[variante % 3];
    let yy = y + d; if (yy >= n) yy -= n;
    let xx = x + d * 2; if (xx >= n) xx -= n; if (xx >= n) xx -= n;
    return this.campos[variante % 3][yy * n + xx];
  }
  // fundo por pixel: fn(u, v, x, y) -> [r, g, b, altura, roughness, alfa?]
  fundo(fn) {
    const n = this.n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [r, g, b, h, rough, alfa] = fn(x / n, y / n, x, y);
        const i = y * n + x;
        this.albedo[i * 4] = r;
        this.albedo[i * 4 + 1] = g;
        this.albedo[i * 4 + 2] = b;
        this.albedo[i * 4 + 3] = alfa === undefined ? 255 : alfa;
        this.altura[i] = h;
        this.rough[i] = rough;
      }
    }
  }
  pixel(x, y, cor, alfa, altura, rough) {
    const n = this.n;
    x = ((x % n) + n) % n;
    y = ((y % n) + n) % n;
    const i = y * n + x;
    const a = Math.max(0, Math.min(1, alfa));
    this.albedo[i * 4] += (cor[0] - this.albedo[i * 4]) * a;
    this.albedo[i * 4 + 1] += (cor[1] - this.albedo[i * 4 + 1]) * a;
    this.albedo[i * 4 + 2] += (cor[2] - this.albedo[i * 4 + 2]) * a;
    if (cor[3] !== undefined) {
      this.albedo[i * 4 + 3] += (cor[3] - this.albedo[i * 4 + 3]) * a;
    }
    if (altura !== undefined) {
      this.altura[i] += (altura - this.altura[i]) * a;
    }
    if (rough !== undefined) {
      this.rough[i] += (rough - this.rough[i]) * a;
    }
  }
  // escrita direta (x,y já dentro da tela): o caminho quente da geração
  escrever(x, y, cor, alfa, altura, rough) {
    const i = y * this.n + x;
    const a = alfa < 0 ? 0 : alfa > 1 ? 1 : alfa;
    const alb = this.albedo, j = i * 4;
    alb[j] += (cor[0] - alb[j]) * a;
    alb[j + 1] += (cor[1] - alb[j + 1]) * a;
    alb[j + 2] += (cor[2] - alb[j + 2]) * a;
    if (cor[3] !== undefined) alb[j + 3] += (cor[3] - alb[j + 3]) * a;
    if (altura !== undefined) this.altura[i] += (altura - this.altura[i]) * a;
    if (rough !== undefined) this.rough[i] += (rough - this.rough[i]) * a;
  }
  deslocamentos(cx, cy, raio) {
    const n = this.n;
    const oxs = cx - raio < 0 ? [0, n] : cx + raio >= n ? [0, -n] : [0];
    const oys = cy - raio < 0 ? [0, n] : cy + raio >= n ? [0, -n] : [0];
    const lista = [];
    for (const oy of oys) for (const ox of oxs) lista.push([ox, oy]);
    return lista;
  }
  // forma preenchida com wrap: elipse girada, retângulo arredondado ou
  // losango. Coordenadas em pixels da tela.
  forma(cx, cy, rx, ry, rot, cor, alfa, altura, rough, tipo = "elipse") {
    const n = this.n;
    const raio = Math.max(rx, ry) + 2;
    const cos = Math.cos(rot), sen = Math.sin(rot);
    const alb = this.albedo, alt = this.altura, rgh = this.rough;
    const a = alfa < 0 ? 0 : alfa > 1 ? 1 : alfa;
    const cr = cor[0], cg = cor[1], cb = cor[2], ca = cor[3];
    for (const [ox, oy] of this.deslocamentos(cx, cy, raio)) {
      const ccx = cx + ox, ccy = cy + oy;
      const x0 = Math.max(0, Math.floor(ccx - raio));
      const x1 = Math.min(n - 1, Math.ceil(ccx + raio));
      const y0 = Math.max(0, Math.floor(ccy - raio));
      const y1 = Math.min(n - 1, Math.ceil(ccy + raio));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - ccx, dy = y - ccy;
          const lx = (dx * cos + dy * sen) / rx;
          const ly = (-dx * sen + dy * cos) / ry;
          let dentro;
          if (tipo === "retangulo") {
            const qx = Math.abs(lx), qy = Math.abs(ly);
            dentro = qx <= 1 && qy <= 1 &&
              (qx < 0.82 || qy < 0.82 ||
                (qx - 0.82) ** 2 + (qy - 0.82) ** 2 < 0.0324);
          } else if (tipo === "losango") {
            dentro = Math.abs(lx) + Math.abs(ly) <= 1;
          } else {
            dentro = lx * lx + ly * ly <= 1;
          }
          if (dentro) {
            const i = y * n + x, j = i * 4;
            alb[j] += (cr - alb[j]) * a;
            alb[j + 1] += (cg - alb[j + 1]) * a;
            alb[j + 2] += (cb - alb[j + 2]) * a;
            if (ca !== undefined) alb[j + 3] += (ca - alb[j + 3]) * a;
            if (altura !== undefined) alt[i] += (altura - alt[i]) * a;
            if (rough !== undefined) rgh[i] += (rough - rgh[i]) * a;
          }
        }
      }
    }
  }
  // segmento grosso com pontas redondas (distância ao segmento)
  linha(x1, y1, x2, y2, largura, cor, alfa, altura, rough) {
    const n = this.n;
    const raio = largura / 2 + 1;
    const vx = x2 - x1, vy = y2 - y1;
    const comp2 = vx * vx + vy * vy || 1;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const alcance = Math.hypot(vx, vy) / 2 + raio;
    const alb = this.albedo, alt = this.altura, rgh = this.rough;
    const a = alfa < 0 ? 0 : alfa > 1 ? 1 : alfa;
    const cr = cor[0], cg = cor[1], cb = cor[2], ca = cor[3];
    for (const [ox, oy] of this.deslocamentos(cx, cy, alcance)) {
      const ax = x1 + ox, ay = y1 + oy;
      const ix0 = Math.max(0, Math.floor(Math.min(ax, ax + vx) - raio));
      const ix1 = Math.min(n - 1, Math.ceil(Math.max(ax, ax + vx) + raio));
      const iy0 = Math.max(0, Math.floor(Math.min(ay, ay + vy) - raio));
      const iy1 = Math.min(n - 1, Math.ceil(Math.max(ay, ay + vy) + raio));
      for (let y = iy0; y <= iy1; y++) {
        for (let x = ix0; x <= ix1; x++) {
          const t = Math.max(0, Math.min(1,
            ((x - ax) * vx + (y - ay) * vy) / comp2));
          const dx = x - (ax + vx * t), dy = y - (ay + vy * t);
          if (dx * dx + dy * dy <= raio * raio) {
            const i = y * n + x, j = i * 4;
            alb[j] += (cr - alb[j]) * a;
            alb[j + 1] += (cg - alb[j + 1]) * a;
            alb[j + 2] += (cb - alb[j + 2]) * a;
            if (ca !== undefined) alb[j + 3] += (ca - alb[j + 3]) * a;
            if (altura !== undefined) alt[i] += (altura - alt[i]) * a;
            if (rough !== undefined) rgh[i] += (rough - rgh[i]) * a;
          }
        }
      }
    }
  }
  // pontinhos (areia, poros, respingo) com wrap
  pontos(quantidade, raioMin, raioMax, cores, alfa, altura, rough) {
    const n = this.n, rand = this.rand;
    for (let i = 0; i < quantidade; i++) {
      const x = rand() * n, y = rand() * n;
      const r = raioMin + rand() * (raioMax - raioMin);
      this.forma(x, y, r, r * (0.7 + rand() * 0.6), rand() * Math.PI,
        variar(escolher(rand, cores), rand, 0.2),
        alfa * (0.6 + rand() * 0.4), altura, rough);
    }
  }
}

// --------------------------------------------------------------- receitas
// Cada receita recebe a Tela e pinta. Escalas pensadas p/ o tamanho-base
// (512 ou 256) e multiplicadas por s = tamanho/base para o baixo caber.
const RECEITAS = {
  // Pedra aparelhada: blocos 50x25 cm em fileiras desencontradas, junta
  // funda, tom por bloco, musgo discreto. Tile físico: 2 m.
  pedraBloco(t, s) {
    const rand = t.rand;
    const argamassa = hex("#6f675a");
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y);
      const c = mistura(argamassa, hex("#857b6b"), n);
      return [...c, 0.22 + n * 0.1, 0.96];
    });
    const cols = 4, rows = 8;
    const bw = t.n / cols, bh = t.n / rows;
    const tons = ["#b3a58d", "#a79a82", "#bcb09a", "#9d9180", "#b8a888", "#a89a7c"]
      .map(hex);
    for (let r = 0; r < rows; r++) {
      const desloc = (r % 2) * bw * 0.5;
      for (let c = -1; c < cols + 1; c++) {
        const cx = c * bw + desloc + bw / 2;
        const cy = r * bh + bh / 2;
        const tom = variar(escolher(rand, tons), rand, 0.13);
        // sombra da junta + bloco + luz de cima (chanfro)
        t.forma(cx, cy + 3 * s, bw / 2 - 3 * s, bh / 2 - 3 * s, 0,
          hex("#4d463c"), 0.85, 0.3, 0.97, "retangulo");
        t.forma(cx, cy, bw / 2 - 4 * s, bh / 2 - 4 * s, 0,
          tom, 1, 0.78, 0.88, "retangulo");
        t.forma(cx, cy - bh * 0.3, bw / 2 - 8 * s, bh * 0.16, 0,
          mistura(tom, hex("#e8dfca"), 0.55), 0.5, 0.85, 0.82, "retangulo");
        // desgaste: manchas e lascas dentro do bloco
        for (let i = 0; i < 17; i++) {
          const px = cx + (rand() - 0.5) * bw * 0.86;
          const py = cy + (rand() - 0.5) * bh * 0.8;
          t.forma(px, py, (2 + rand() * 7) * s, (1.5 + rand() * 4) * s,
            rand() * 3, variar(tom, rand, 0.3), 0.35, 0.72, 0.92);
        }
      }
    }
    t.pontos(1600 * s * s + 300, 0.7 * s, 1.8 * s,
      ["#8a7d68", "#c9bda2", "#776c5a"].map(hex), 0.5, 0.8, 0.95);
    // musgo perto das juntas de baixo
    for (let i = 0; i < 130; i++) {
      const x = rand() * t.n;
      const y = Math.floor(rand() * rows) * bh + bh - rand() * 7 * s;
      t.forma(x, y, (3 + rand() * 9) * s, (2 + rand() * 4) * s, 0,
        variar(hex("#4d6b35"), rand, 0.3), 0.4, 0.42, 0.98);
    }
  },

  // Rocha natural (pedras do lago): facetas irregulares, fissuras, líquen.
  rocha(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#6e675c"), hex("#948a78"), n * 0.75 + f * 0.25);
      return [...c, 0.35 + n * 0.4, 0.94];
    });
    const tons = ["#8d8271", "#7a7264", "#9c9180", "#6d665b", "#a29885"].map(hex);
    for (let i = 0; i < 110; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      const rx = (22 + rand() * 55) * s, ry = rx * (0.55 + rand() * 0.6);
      const tom = variar(escolher(rand, tons), rand, 0.15);
      t.forma(x + 3 * s, y + 4 * s, rx, ry, rand() * 3,
        hex("#453f36"), 0.55, 0.3, 0.97, "losango");
      t.forma(x, y, rx, ry, rand() * 3, tom, 0.92,
        0.55 + rand() * 0.35, 0.92, "losango");
      t.forma(x - rx * 0.25, y - ry * 0.3, rx * 0.45, ry * 0.4, rand() * 3,
        mistura(tom, hex("#d8cdb4"), 0.5), 0.45, 0.9, 0.85, "losango");
    }
    for (let i = 0; i < 17; i++) { // fissuras
      let x = rand() * t.n, y = rand() * t.n;
      let ang = rand() * Math.PI * 2;
      for (let seg = 0; seg < 5; seg++) {
        const nx = x + Math.cos(ang) * 26 * s, ny = y + Math.sin(ang) * 26 * s;
        t.linha(x, y, nx, ny, 1.9 * s, hex("#453e34"), 0.55, 0.2, 0.98);
        x = nx; y = ny; ang += (rand() - 0.5) * 1.1;
      }
    }
    t.pontos(220, 2 * s, 7 * s, ["#7d8f57", "#a9b07a", "#5d7342"].map(hex),
      0.4, 0.6, 0.98); // líquen/musgo
    t.pontos(1500 * s * s + 250, 0.7 * s, 1.7 * s,
      ["#5d564c", "#b3a892"].map(hex), 0.5, 0.75, 0.95);
  },

  concreto(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#b7ae9c"), hex("#d3cbb8"), n * 0.7 + f * 0.3);
      return [...c, 0.55 + f * 0.2, 0.92];
    });
    for (let i = 0; i < 26; i++) { // manchas de umidade/escorrido
      const x = rand() * t.n;
      t.linha(x, rand() * t.n, x + (rand() - 0.5) * 8 * s,
        rand() * t.n, (5 + rand() * 14) * s,
        hex("#8f8672"), 0.16, 0.5, 0.85);
    }
    for (let linha = 0; linha < 4; linha++) { // juntas de fôrma
      const y = (linha + 0.5) * t.n / 4;
      t.linha(0, y, t.n, y, 2.2 * s, hex("#7e7663"), 0.75, 0.3, 0.95);
    }
    t.pontos(2600 * s * s + 400, 0.6 * s, 1.6 * s,
      ["#9a917c", "#e2dac6", "#857c68"].map(hex), 0.55, 0.6, 0.95);
    t.pontos(120, 1.6 * s, 3.4 * s, ["#6f6757"].map(hex), 0.7, 0.32, 0.97);
  },

  // Casca com fissuras verticais profundas e placas.
  casca(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(1, x, y);
      const c = mistura(hex("#4c3624"), hex("#75543a"), n);
      return [...c, 0.3 + n * 0.3, 0.97];
    });
    const tons = ["#7d5a3e", "#8f6a48", "#6b4c34", "#9c7852", "#5d4230"].map(hex);
    for (let i = 0; i < 185; i++) { // cristas verticais onduladas
      let x = rand() * t.n;
      const tom = variar(escolher(rand, tons), rand, 0.2);
      const larg = (6 + rand() * 13) * s;
      for (let y = -20; y < t.n + 20; y += 34 * s) {
        const nx = x + (rand() - 0.5) * 13 * s;
        t.linha(x, y, nx, y + 36 * s, larg, tom, 0.95, 0.82, 0.96);
        t.linha(x - larg * 0.28, y, nx - larg * 0.28, y + 36 * s,
          larg * 0.32, mistura(tom, hex("#a9825e"), 0.6), 0.6, 0.95, 0.93);
        x = nx;
      }
    }
    for (let i = 0; i < 46; i++) { // fissuras escuras fundas
      let x = rand() * t.n;
      for (let y = -10; y < t.n + 10; y += 42 * s) {
        const nx = x + (rand() - 0.5) * 10 * s;
        t.linha(x, y, nx, y + 44 * s, (2.6 + rand() * 3) * s,
          hex("#2c1c10"), 0.85, 0.1, 1);
        x = nx;
      }
    }
    t.pontos(160, 2 * s, 6 * s, ["#5c6e3e", "#74854c"].map(hex), 0.3, 0.5, 1);
  },

  // Casca escamosa da araucária: placas losangulares sobrepostas.
  cascaAraucaria(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#33241a"), hex("#4c3828"), t.ruido(1, x, y));
      return [...c, 0.3, 0.97];
    });
    const tons = ["#6e5138", "#7f5f42", "#5b4230", "#8a6a4c"].map(hex);
    const cols = 9, rows = 13;
    const bw = t.n / cols, bh = t.n / rows;
    for (let r = -1; r < rows + 1; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const cx = c * bw + (r % 2) * bw / 2 + bw / 2 + (rand() - 0.5) * 5 * s;
        const cy = r * bh + bh / 2;
        const tom = variar(escolher(rand, tons), rand, 0.18);
        t.forma(cx, cy + 3 * s, bw * 0.56, bh * 0.72, 0,
          hex("#241811"), 0.9, 0.25, 0.98, "losango");
        t.forma(cx, cy, bw * 0.54, bh * 0.7, 0, tom, 1, 0.8, 0.95, "losango");
        t.forma(cx, cy - bh * 0.18, bw * 0.3, bh * 0.36, 0,
          mistura(tom, hex("#b28a5e"), 0.55), 0.65, 0.95, 0.92, "losango");
      }
    }
  },

  // Copa: massa de folhas legível — aglomerados de folhinhas com sombra
  // interna e luz nas pontas. Tile físico ~2,5 m.
  copa(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y);
      const c = mistura(hex("#173d1e"), hex("#26542a"), n);
      return [...c, 0.3 + n * 0.25, 0.82];
    });
    const tons = ["#2e6b30", "#3a7d36", "#4c8f3d", "#5da244", "#256027",
      "#6fae4a", "#87bd55"].map(hex);
    for (let cluster = 0; cluster < 68; cluster++) {
      const cx = rand() * t.n, cy = rand() * t.n;
      const raioCluster = (26 + rand() * 44) * s;
      const folhas = 26;
      for (let i = 0; i < folhas; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * raioCluster;
        const x = cx + Math.cos(ang) * dist;
        const y = cy + Math.sin(ang) * dist;
        const luz = 1 - dist / (raioCluster * 1.35);
        const tom = mistura(
          variar(escolher(rand, tons), rand, 0.18),
          hex("#9ccb62"), Math.max(0, luz - 0.55) * 0.9);
        const rx = (7 + rand() * 10) * s, ry = rx * (0.42 + rand() * 0.25);
        const rot = rand() * Math.PI;
        t.forma(x + 2 * s, y + 3 * s, rx, ry, rot,
          hex("#122e16"), 0.55, 0.42, 0.88);
        t.forma(x, y, rx, ry, rot, tom, 0.97,
          0.62 + luz * 0.33, 0.66 + rand() * 0.2);
        if (rand() < 0.4) { // nervura central
          const dx = Math.cos(rot) * rx * 0.8, dy = Math.sin(rot) * rx * 0.8;
          t.linha(x - dx, y - dy, x + dx, y + dy, 1.3 * s,
            mistura(tom, hex("#cfe89a"), 0.55), 0.55, 0.9, 0.6);
        }
      }
    }
  },

  // Copa guarda-chuva da araucária: raminhos radiais com agulhas.
  araucariaCopa(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#14301d"), hex("#1f4729"), t.ruido(0, x, y));
      return [...c, 0.32, 0.85];
    });
    const tons = ["#2c5f38", "#38744a", "#47885a", "#25502f", "#57a06b"].map(hex);
    for (let i = 0; i < 255; i++) {
      const cx = rand() * t.n, cy = rand() * t.n;
      const angBase = rand() * Math.PI * 2;
      const comp = (30 + rand() * 42) * s;
      const tom = variar(escolher(rand, tons), rand, 0.2);
      const ex = cx + Math.cos(angBase) * comp;
      const ey = cy + Math.sin(angBase) * comp;
      t.linha(cx, cy, ex, ey, 2.2 * s, hex("#2c2118"), 0.9, 0.55, 0.9);
      const agulhas = 14;
      for (let a = 0; a < agulhas; a++) {
        const tt = a / agulhas;
        const px = cx + (ex - cx) * tt, py = cy + (ey - cy) * tt;
        const tam = (11 * (1 - tt * 0.55) + 3) * s;
        for (const lado of [-1, 1]) {
          const ang = angBase + lado * (0.75 + rand() * 0.35);
          t.linha(px, py, px + Math.cos(ang) * tam, py + Math.sin(ang) * tam,
            2.5 * s, mistura(tom, hex("#8fc48a"), tt * 0.45),
            0.95, 0.7 + tt * 0.25, 0.72);
        }
      }
    }
  },

  // Buxo/topiaria: folhagem miúda e densa.
  buxo(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#16351c"), hex("#214d26"), t.ruido(1, x, y));
      return [...c, 0.35, 0.85];
    });
    const tons = ["#2a612e", "#37763a", "#478c42", "#5da24c", "#7ab85a"].map(hex);
    for (let i = 0; i < 3800; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      const luz = t.ruido(0, Math.floor(x), Math.floor(y));
      const tom = mistura(variar(escolher(rand, tons), rand, 0.2),
        hex("#a5d47a"), Math.max(0, luz - 0.62) * 1.1);
      const r = (2.4 + rand() * 3.6) * s;
      t.forma(x, y, r * 1.35, r, rand() * Math.PI, tom, 0.96,
        0.55 + luz * 0.4, 0.68 + rand() * 0.18);
    }
  },

  // Folha larga tropical (plantas da estufa, ervas das sensações).
  folhaLarga(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#15351d"), hex("#21502a"), t.ruido(0, x, y));
      return [...c, 0.3, 0.84];
    });
    const tons = ["#2f7038", "#3d8544", "#4f9a50", "#66b35e", "#276030"].map(hex);
    for (let i = 0; i < 145; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      const rx = (26 + rand() * 40) * s, ry = rx * (0.3 + rand() * 0.16);
      const rot = rand() * Math.PI;
      const tom = variar(escolher(rand, tons), rand, 0.18);
      t.forma(x + 3 * s, y + 4 * s, rx, ry, rot, hex("#0f2a14"), 0.6, 0.4, 0.88);
      t.forma(x, y, rx, ry, rot, tom, 0.98, 0.74, 0.55 + rand() * 0.2);
      const dx = Math.cos(rot), dy = Math.sin(rot);
      t.linha(x - dx * rx * 0.92, y - dy * rx * 0.92,
        x + dx * rx * 0.92, y + dy * rx * 0.92, 2.4 * s,
        mistura(tom, hex("#c4e39a"), 0.6), 0.8, 0.92, 0.5);
      for (let v = -4; v <= 4; v++) {
        if (!v) continue;
        const px = x + dx * rx * v * 0.17, py = y + dy * rx * v * 0.17;
        for (const lado of [-1, 1]) {
          t.linha(px, py,
            px + (-dy * lado * ry * 0.85 + dx * rx * 0.12),
            py + (dx * lado * ry * 0.85 + dy * rx * 0.12),
            1.2 * s, mistura(tom, hex("#a8d47e"), 0.45), 0.5, 0.85, 0.55);
        }
      }
    }
  },

  // Gramado: mancha larga, terra aparecendo e milhares de lâminas.
  grama(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const mancha = t.ruido(0, x, y), f = t.ruido(2, x, y);
      let c = mistura(hex("#2c5c26"), hex("#4a7f33"), mancha);
      if (mancha < 0.34) c = mistura(c, hex("#5d4a2e"), (0.34 - mancha) * 1.7);
      c = mistura(c, hex("#6f9a3f"), Math.max(0, f - 0.62) * 0.9);
      return [...c, 0.38 + f * 0.25, 0.94];
    });
    const tons = ["#3d7a30", "#4f9038", "#65a844", "#7dbc52", "#2f6628",
      "#93c95e"].map(hex);
    const laminas = Math.round(8200 * s * s) + 1200;
    for (let i = 0; i < laminas; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      const alt = (7 + rand() * 13) * s;
      const incl = (rand() - 0.5) * 7 * s;
      const tom = variar(escolher(rand, tons), rand, 0.22);
      t.linha(x, y, x + incl, y - alt, 1.7 * s, tom, 0.92,
        0.72 + rand() * 0.25, 0.82);
      if (rand() < 0.35) {
        t.linha(x + incl, y - alt, x + incl * 1.7, y - alt * 1.22,
          1.1 * s, mistura(tom, hex("#c9e88e"), 0.5), 0.85, 0.95, 0.78);
      }
    }
    t.pontos(90, 1.6 * s, 3 * s, ["#f2f0d8", "#e8d66a"].map(hex), 0.8, 0.8, 0.8);
  },

  terra(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#4a3520"), hex("#6e5133"), n * 0.7 + f * 0.3);
      return [...c, 0.35 + f * 0.3, 0.98];
    });
    t.pontos(2600 * s * s + 350, 1 * s, 3.2 * s,
      ["#3a2817", "#7d5f3c", "#8f7350", "#2e2013"].map(hex), 0.8, 0.62, 0.98);
    for (let i = 0; i < 40; i++) { // raízes/gravetos e folhas secas
      const x = rand() * t.n, y = rand() * t.n, ang = rand() * Math.PI * 2;
      const comp = (14 + rand() * 34) * s;
      t.linha(x, y, x + Math.cos(ang) * comp, y + Math.sin(ang) * comp,
        2 * s, hex("#33220f"), 0.8, 0.55, 0.98);
      t.forma(rand() * t.n, rand() * t.n, 6 * s, 3.4 * s, rand() * 3,
        variar(escolher(rand, ["#9a7434", "#7d5a28", "#b08a42"].map(hex)), rand, 0.2),
        0.75, 0.66, 0.95);
    }
  },

  // Saibro: pedrinhas individuais com sombra e brilho sobre poeira.
  saibro(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#9a6a48"), hex("#bd8c5f"), n * 0.65 + f * 0.35);
      return [...c, 0.34 + f * 0.2, 0.97];
    });
    const tons = ["#c9a06e", "#b38154", "#d8b98a", "#a06a44", "#c4b49a",
      "#8f5f3d", "#e0cda6"].map(hex);
    const pedrinhas = Math.round(3000 * s * s) + 450;
    for (let i = 0; i < pedrinhas; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      const rx = (2.2 + rand() * 4.6) * s, ry = rx * (0.62 + rand() * 0.5);
      const rot = rand() * Math.PI;
      const tom = variar(escolher(rand, tons), rand, 0.2);
      t.forma(x + 1.4 * s, y + 1.8 * s, rx, ry, rot,
        hex("#5f4028"), 0.65, 0.4, 0.98);
      t.forma(x, y, rx, ry, rot, tom, 0.98, 0.72 + rand() * 0.22, 0.9);
      t.forma(x - rx * 0.3, y - ry * 0.35, rx * 0.42, ry * 0.36, rot,
        mistura(tom, hex("#fff0d0"), 0.6), 0.7, 0.95, 0.82);
    }
    for (let i = 0; i < 36; i++) { // pegadas/uso: manchas compactadas
      t.forma(rand() * t.n, rand() * t.n, (16 + rand() * 30) * s,
        (8 + rand() * 14) * s, rand() * 3, hex("#8a5c3a"), 0.22, 0.42, 0.99);
    }
  },

  // Pista de caminhada: agregado fino compactado, trincas, desgaste.
  pista(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#7c6a5c"), hex("#9a8874"), n * 0.6 + f * 0.4);
      return [...c, 0.45 + f * 0.18, 0.94];
    });
    t.pontos(5200 * s * s + 700, 0.7 * s, 2 * s,
      ["#6b5a4c", "#b3a18c", "#8a7460", "#c2b096"].map(hex), 0.85, 0.68, 0.95);
    for (let i = 0; i < 8; i++) {
      let x = rand() * t.n, y = rand() * t.n, ang = rand() * Math.PI * 2;
      for (let seg = 0; seg < 6; seg++) {
        const nx = x + Math.cos(ang) * 17 * s, ny = y + Math.sin(ang) * 17 * s;
        t.linha(x, y, nx, ny, 1.6 * s, hex("#55483c"), 0.5, 0.32, 0.98);
        x = nx; y = ny; ang += (rand() - 0.5) * 0.9;
      }
    }
    for (let i = 0; i < 12; i++) {
      t.forma(rand() * t.n, rand() * t.n, (30 + rand() * 55) * s,
        (10 + rand() * 18) * s, rand() * 3, hex("#a68f72"), 0.2, 0.5, 0.97);
    }
  },

  // Madeira: tábuas com veio, nós, junta e pregos.
  madeira(t, s) {
    const rand = t.rand;
    const tabuas = 5;
    const alt = t.n / tabuas;
    const tons = ["#7d5636", "#8a623e", "#6f4c30", "#966c44"].map(hex);
    const tonsTabua = Array.from({ length: tabuas },
      () => variar(escolher(rand, tons), rand, 0.12));
    t.fundo((u, v, x, y) => {
      const idx = Math.min(tabuas - 1, Math.floor(v * tabuas));
      const n = t.ruido(1, x, y);
      const veio = 0.5 + 0.5 * Math.sin(
        (v * tabuas * 7 + n * 2.4 + Math.sin(u * 19) * 0.12) * Math.PI * 2);
      let c = mistura(tonsTabua[idx], hex("#5b3d24"), veio * 0.42);
      c = mistura(c, hex("#a97c50"), Math.max(0, n - 0.66) * 0.8);
      return [...c, 0.52 + veio * 0.3, 0.8];
    });
    for (let i = 0; i < tabuas; i++) {
      const y = i * alt;
      t.linha(0, y, t.n, y, 3.4 * s, hex("#38240f"), 0.95, 0.18, 0.95);
      t.linha(0, y + 3 * s, t.n, y + 3 * s, 1.6 * s,
        hex("#b98a5a"), 0.55, 0.9, 0.75);
      for (const fx of [0.06, 0.94]) { // pregos
        t.forma(fx * t.n, y + alt / 2, 3.2 * s, 3.2 * s, 0,
          hex("#2e2a26"), 0.95, 0.4, 0.45);
        t.forma(fx * t.n - 1 * s, y + alt / 2 - 1 * s, 1.2 * s, 1.2 * s, 0,
          hex("#cfc8ba"), 0.9, 0.7, 0.3);
      }
    }
    for (let i = 0; i < 9; i++) { // nós
      const x = rand() * t.n;
      const y = (Math.floor(rand() * tabuas) + 0.3 + rand() * 0.4) * alt;
      for (let anel = 5; anel >= 1; anel--) {
        t.forma(x, y, anel * 3.4 * s, anel * 2.2 * s, 0,
          anel % 2 ? hex("#4c3018") : hex("#7a5230"), 0.75,
          0.5 + anel * 0.05, 0.86);
      }
    }
  },

  ceramica(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const anel = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 26 + n * 3);
      let c = mistura(hex("#9a5136"), hex("#bd6c44"), n * 0.7 + f * 0.3);
      c = mistura(c, hex("#7e3f28"), anel * 0.28);
      return [...c, 0.55 + anel * 0.22, 0.88];
    });
    for (const fy of [0.08, 0.92]) { // faixas do cachepô
      t.linha(0, fy * t.n, t.n, fy * t.n, 9 * s, hex("#6e3822"), 0.85, 0.42, 0.92);
      t.linha(0, fy * t.n + 7 * s, t.n, fy * t.n + 7 * s, 2.4 * s,
        hex("#d88a5c"), 0.7, 0.85, 0.8);
    }
    t.pontos(1800 * s * s + 250, 0.7 * s, 1.8 * s,
      ["#7e422a", "#cf8256", "#5f301e"].map(hex), 0.6, 0.66, 0.92);
    for (let i = 0; i < 12; i++) { // lascas e escorrido de água
      const x = rand() * t.n;
      t.linha(x, rand() * t.n * 0.4, x + (rand() - 0.5) * 6 * s,
        t.n * (0.55 + rand() * 0.45), (3 + rand() * 7) * s,
        hex("#5d4632"), 0.2, 0.5, 0.7);
    }
  },

  metalBranco(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#d9dcd2"), hex("#f0f1e8"), n * 0.65 + f * 0.35);
      return [...c, 0.62 + f * 0.12, 0.42];
    });
    for (let i = 0; i <= 4; i++) { // emendas de chapa + rebites
      const p = i * t.n / 4;
      t.linha(p, 0, p, t.n, 2 * s, hex("#9aa094"), 0.8, 0.4, 0.5);
      t.linha(0, p, t.n, p, 2 * s, hex("#9aa094"), 0.8, 0.4, 0.5);
      for (let j = 0; j < 8; j++) {
        t.forma(p + 7 * s, (j + 0.5) * t.n / 8, 2.4 * s, 2.4 * s, 0,
          hex("#7d8378"), 0.9, 0.85, 0.38);
      }
    }
    for (let i = 0; i < 15; i++) { // ferrugem escorrendo
      const x = rand() * t.n, y = rand() * t.n;
      t.linha(x, y, x + (rand() - 0.5) * 5 * s, y + (30 + rand() * 90) * s,
        (2 + rand() * 4) * s, hex("#9a5a34"), 0.2, 0.55, 0.85);
      t.forma(x, y, (3 + rand() * 7) * s, (2 + rand() * 5) * s, 0,
        hex("#7e4526"), 0.38, 0.5, 0.92);
    }
    t.pontos(500, 0.7 * s, 1.6 * s, ["#b9beb0", "#ffffff"].map(hex), 0.5, 0.7, 0.4);
  },

  metalEscuro(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      const c = mistura(hex("#222b28"), hex("#39443f"), n * 0.65 + f * 0.35);
      return [...c, 0.58 + f * 0.14, 0.48];
    });
    for (let i = 0; i < 34; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      t.forma(x, y, (3 + rand() * 12) * s, (2 + rand() * 7) * s, rand() * 3,
        variar(hex("#8a4f2c"), rand, 0.25), 0.5, 0.5, 0.92);
      t.linha(x, y, x + (rand() - 0.5) * 44 * s, y + (rand() - 0.5) * 44 * s,
        1.3 * s, hex("#9fb0a4"), 0.4, 0.72, 0.35); // risco
    }
    t.pontos(700, 0.7 * s, 1.7 * s, ["#141a18", "#55645c"].map(hex), 0.55, 0.66, 0.55);
  },

  bronze(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y), f = t.ruido(2, x, y);
      let c = mistura(hex("#5d4026"), hex("#8a6136"), n);
      c = mistura(c, hex("#4f7a68"), Math.max(0, f - 0.58) * 1.5); // pátina
      return [...c, 0.55 + f * 0.2, 0.42];
    });
    for (let i = 0; i < 90; i++) {
      const x = rand() * t.n, y = rand() * t.n;
      t.linha(x, y, x + (rand() - 0.5) * 60 * s, y + (rand() - 0.5) * 60 * s,
        2 * s, hex("#c49a5e"), 0.35, 0.8, 0.3);
    }
    t.pontos(900, 0.8 * s, 2.4 * s,
      ["#3f5f52", "#a87c46", "#2e2114"].map(hex), 0.55, 0.62, 0.6);
  },

  cobertura(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#4a3226"), hex("#5f4030"), t.ruido(0, x, y));
      return [...c, 0.3, 0.92];
    });
    const cols = 8, rows = 7;
    const bw = t.n / cols, bh = t.n / rows;
    const tons = ["#8a4f36", "#9c5c3e", "#7a4430", "#a86a46"].map(hex);
    for (let r = -1; r < rows + 1; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const cx = c * bw + (r % 2) * bw / 2 + bw / 2;
        const cy = r * bh + bh / 2;
        const tom = variar(escolher(rand, tons), rand, 0.16);
        t.forma(cx, cy + 4 * s, bw * 0.52, bh * 0.58, 0,
          hex("#332016"), 0.9, 0.28, 0.96);
        t.forma(cx, cy, bw * 0.5, bh * 0.56, 0, tom, 1, 0.78, 0.9);
        t.linha(cx - bw * 0.28, cy - bh * 0.4, cx - bw * 0.28, cy + bh * 0.42,
          3.4 * s, mistura(tom, hex("#d89a6c"), 0.55), 0.65, 0.94, 0.85);
        t.linha(cx + bw * 0.3, cy - bh * 0.4, cx + bw * 0.3, cy + bh * 0.42,
          3 * s, hex("#4c2c1e"), 0.65, 0.45, 0.94);
      }
    }
    t.pontos(160, 2 * s, 6 * s, ["#5d6e3e"].map(hex), 0.35, 0.6, 0.98);
  },

  // Fachada do skyline: painéis, janelinhas com reflexo e ar-condicionado.
  predio(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y);
      const c = mistura(hex("#98a0a4"), hex("#bcc2c2"), n);
      return [...c, 0.55, 0.85];
    });
    const cols = 6, rows = 9;
    const bw = t.n / cols, bh = t.n / rows;
    for (let r = 0; r < rows; r++) {
      t.linha(0, r * bh, t.n, r * bh, 2.4 * s, hex("#767e82"), 0.85, 0.42, 0.9);
      for (let c = 0; c < cols; c++) {
        const cx = c * bw + bw / 2, cy = r * bh + bh / 2;
        const acesa = rand() < 0.14;
        const vidro = acesa
          ? variar(hex("#e8c98a"), rand, 0.12)
          : variar(escolher(rand,
              ["#33505e", "#40626e", "#2a424e", "#52707c"].map(hex)), rand, 0.15);
        t.forma(cx, cy, bw * 0.34, bh * 0.36, 0,
          hex("#5d666a"), 1, 0.46, 0.8, "retangulo");
        t.forma(cx, cy, bw * 0.3, bh * 0.32, 0, vidro, 1, 0.52,
          acesa ? 0.6 : 0.18, "retangulo");
        t.linha(cx - bw * 0.3, cy + bh * 0.32, cx + bw * 0.1, cy - bh * 0.32,
          5 * s, hex("#cfe2ea"), acesa ? 0.12 : 0.5, 0.56, 0.12);
        t.linha(cx, cy - bh * 0.32, cx, cy + bh * 0.32, 2 * s,
          hex("#454e52"), 0.9, 0.5, 0.7);
        if (rand() < 0.3) { // caixa de ar-condicionado
          t.forma(cx + bw * 0.24, cy + bh * 0.44, bw * 0.16, bh * 0.1, 0,
            hex("#d4d8d2"), 0.95, 0.72, 0.7, "retangulo");
        }
      }
    }
    for (let i = 0; i < 20; i++) {
      const x = rand() * t.n;
      t.linha(x, rand() * t.n * 0.5, x, t.n, (4 + rand() * 9) * s,
        hex("#6e767a"), 0.2, 0.5, 0.9);
    }
  },

  // Canteiro de flores: alfa = máscara (1 pétala, 0,55 centro, 0 folha);
  // a cor da pétala vem do material (amarela/rosa/vermelha...).
  flor(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#1c4622"), hex("#2c5c2c"), t.ruido(1, x, y));
      return [...c, 0.36, 0.86, 0];
    });
    for (let i = 0; i < 2100; i++) { // folhagem do canteiro
      const x = rand() * t.n, y = rand() * t.n;
      const r = (2.6 + rand() * 4.4) * s;
      t.forma(x, y, r * 1.4, r, rand() * Math.PI,
        variar(escolher(rand,
          ["#2e6b30", "#3f8438", "#57a047", "#256027"].map(hex)), rand, 0.2),
        0.95, 0.55 + rand() * 0.25, 0.78);
    }
    const flores = 240;
    for (let i = 0; i < flores; i++) {
      const cx = rand() * t.n, cy = rand() * t.n;
      const raio = (6.5 + rand() * 6) * s;
      const rot0 = rand() * Math.PI;
      t.forma(cx + 1.6 * s, cy + 2.4 * s, raio * 1.05, raio * 1.05, 0,
        [18, 44, 20, 0], 0.55, 0.5, 0.88);
      for (let p = 0; p < 6; p++) {
        const ang = rot0 + p * Math.PI / 3;
        const px = cx + Math.cos(ang) * raio * 0.62;
        const py = cy + Math.sin(ang) * raio * 0.62;
        const luz = 205 + rand() * 50;
        t.forma(px, py, raio * 0.58, raio * 0.36, ang,
          [luz, luz * 0.97, luz * 0.94, 255], 0.98, 0.86, 0.62);
        t.linha(cx, cy, px, py, 1.2 * s,
          [150, 145, 140, 255], 0.5, 0.88, 0.65);
      }
      t.forma(cx, cy, raio * 0.34, raio * 0.34, 0,
        [92, 72, 40, 140], 1, 0.97, 0.72);
      t.pontos(3, 0.8 * s, 1.4 * s, [[60, 44, 24, 140]], 0.9, 0.99, 0.8);
    }
  },

  nenufar(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#173d2a"), hex("#21503a"), t.ruido(0, x, y));
      return [...c, 0.3, 0.5];
    });
    for (let i = 0; i < 42; i++) {
      const cx = rand() * t.n, cy = rand() * t.n;
      const r = (20 + rand() * 34) * s;
      const tom = variar(escolher(rand,
        ["#2e6e3e", "#3c8548", "#4f9a54", "#276034"].map(hex)), rand, 0.18);
      t.forma(cx + 2 * s, cy + 3 * s, r, r * 0.94, 0, hex("#0e2c1c"), 0.65, 0.36, 0.6);
      t.forma(cx, cy, r, r * 0.94, 0, tom, 0.98, 0.72, 0.42);
      const corte = rand() * Math.PI * 2;
      t.linha(cx, cy, cx + Math.cos(corte) * r, cy + Math.sin(corte) * r,
        5 * s, hex("#173d2a"), 0.95, 0.4, 0.55); // entalhe da folha
      for (let v = 0; v < 9; v++) {
        const ang = v / 9 * Math.PI * 2 + rand() * 0.2;
        t.linha(cx, cy, cx + Math.cos(ang) * r * 0.92,
          cy + Math.sin(ang) * r * 0.86, 1.5 * s,
          mistura(tom, hex("#b8dc96"), 0.55), 0.6, 0.84, 0.4);
      }
      if (rand() < 0.22) { // flor de lótus
        for (let p = 0; p < 6; p++) {
          const ang = p * Math.PI / 3;
          t.forma(cx + Math.cos(ang) * 6 * s, cy + Math.sin(ang) * 6 * s,
            7 * s, 4 * s, ang, hex("#f2c9d8"), 0.98, 0.95, 0.55);
        }
        t.forma(cx, cy, 3.4 * s, 3.4 * s, 0, hex("#e8c85a"), 1, 1, 0.6);
      }
    }
    t.pontos(260, 0.8 * s, 2 * s, ["#cfe8e2"].map(hex), 0.5, 0.85, 0.15);
  },

  // Escamas da carpa (alfa = máscara p/ tingir com a cor do material).
  carpa(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const c = mistura(hex("#c8b9a2"), hex("#e6dac4"), t.ruido(0, x, y));
      return [...c, 0.45, 0.42, 120];
    });
    const cols = 10, rows = 12;
    const bw = t.n / cols, bh = t.n / rows;
    for (let r = -1; r < rows + 1; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const cx = c * bw + (r % 2) * bw / 2 + bw / 2;
        const cy = r * bh + bh / 2;
        const mancha = t.ruido(0, Math.floor(cx) % t.n, Math.floor(cy) % t.n);
        const alfa = mancha > 0.46 ? 255 : 90;
        const luz = 190 + rand() * 60;
        t.forma(cx, cy + 2.4 * s, bw * 0.54, bh * 0.62, 0,
          [110, 96, 80, alfa], 0.9, 0.42, 0.5);
        t.forma(cx, cy, bw * 0.52, bh * 0.6, 0,
          [luz, luz * 0.96, luz * 0.9, alfa], 0.98, 0.74, 0.36);
        t.forma(cx - bw * 0.16, cy - bh * 0.2, bw * 0.26, bh * 0.28, -0.4,
          [255, 252, 244, alfa], 0.75, 0.92, 0.26);
      }
    }
  },

  placa(t, s) {
    const rand = t.rand;
    const tabuas = 4;
    const alt = t.n / tabuas;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(1, x, y);
      const veio = 0.5 + 0.5 * Math.sin(
        (v * tabuas * 6 + n * 2.2) * Math.PI * 2);
      let c = mistura(hex("#1e4d2a"), hex("#2f7040"), n * 0.7 + veio * 0.3);
      c = mistura(c, hex("#173d21"), veio * 0.35);
      return [...c, 0.58 + veio * 0.2, 0.72];
    });
    for (let i = 0; i < tabuas; i++) {
      const y = i * alt;
      t.linha(0, y, t.n, y, 3 * s, hex("#102b17"), 0.95, 0.25, 0.85);
      t.linha(0, y + 2.6 * s, t.n, y + 2.6 * s, 1.4 * s,
        hex("#4c8a58"), 0.55, 0.85, 0.65);
    }
    // tinta gasta mostrando a madeira por baixo
    t.pontos(420, 0.8 * s, 2.6 * s, ["#8a623e", "#c9a06e"].map(hex),
      0.55, 0.55, 0.85);
    for (let i = 0; i < 9; i++) {
      t.linha(rand() * t.n, rand() * t.n, rand() * t.n, rand() * t.n,
        1.4 * s, hex("#a97c50"), 0.35, 0.6, 0.8);
    }
  },

  letras(t, s) {
    RECEITAS.concreto(t, s);
  },

  // Vidro: albedo é só sujeira/escorrido (alfa = quanto suja); o shader
  // mistura na opacidade. Altura baixa = normal quase liso.
  vidro(t, s) {
    const rand = t.rand;
    t.fundo((u, v, x, y) => {
      const n = t.ruido(0, x, y);
      return [196, 222, 226, 0.5 + n * 0.04, 0.08, 26 + n * 30];
    });
    for (let i = 0; i < 70; i++) { // escorridos verticais
      const x = rand() * t.n, y = rand() * t.n * 0.5;
      t.linha(x, y, x + (rand() - 0.5) * 4 * s, y + (60 + rand() * 170) * s,
        (2 + rand() * 7) * s, [168, 196, 198, 120], 0.4, 0.52, 0.22);
    }
    t.pontos(900, 0.7 * s, 2.4 * s, [[210, 228, 226, 90]], 0.45, 0.52, 0.3);
    for (let i = 0; i < 14; i++) { // manchas de poeira/pólen
      t.forma(rand() * t.n, rand() * t.n, (18 + rand() * 44) * s,
        (12 + rand() * 26) * s, rand() * 3, [186, 204, 178, 70],
        0.35, 0.51, 0.45);
    }
  },

  // Normal de água: altura de ondas periódicas; albedo só p/ contact sheet.
  aguaNormal(t, s) {
    const n = t.n;
    t.fundo((u, v, x, y) => {
      const a = t.ruido(1, x, y), b = t.ruido(2, x, y);
      const onda =
        Math.sin((u * 7 + a * 1.7) * Math.PI * 2) * 0.32 +
        Math.sin((v * 9 - b * 1.4) * Math.PI * 2) * 0.26 +
        Math.sin(((u + v) * 13 + a * 2.2) * Math.PI * 2) * 0.18 +
        (a - 0.5) * 0.5 + (b - 0.5) * 0.34;
      const h = 0.5 + onda * 0.42;
      const c = mistura(hex("#1d6a72"), hex("#7fc4c6"),
        Math.max(0, Math.min(1, h)));
      return [...c, h, 0.06];
    });
  },
};

// Metadados: tamanho-base, força do normal e tile físico (metros por
// repetição) — a escala triplanar é 1/tile, ajustável por material.
export const TIPOS_TEXTURA = {
  pedraBloco: { base: 320, normal: 3.4, tile: 2.0 },
  rocha: { base: 320, normal: 3.0, tile: 1.6 },
  concreto: { base: 160, normal: 1.7, tile: 2.2 },
  casca: { base: 320, normal: 3.6, tile: 1.3 },
  cascaAraucaria: { base: 160, normal: 3.2, tile: 1.1 },
  copa: { base: 320, normal: 2.5, tile: 2.6 },
  araucariaCopa: { base: 320, normal: 2.7, tile: 2.8 },
  buxo: { base: 224, normal: 2.6, tile: 1.0 },
  folhaLarga: { base: 224, normal: 2.2, tile: 1.7 },
  grama: { base: 320, normal: 2.1, tile: 2.1 },
  terra: { base: 160, normal: 2.4, tile: 1.8 },
  saibro: { base: 320, normal: 2.9, tile: 1.25 },
  pista: { base: 160, normal: 2.0, tile: 2.0 },
  madeira: { base: 320, normal: 2.5, tile: 1.7 },
  ceramica: { base: 160, normal: 1.9, tile: 0.85 },
  metalBranco: { base: 160, normal: 1.5, tile: 1.6 },
  metalEscuro: { base: 160, normal: 1.8, tile: 1.4 },
  bronze: { base: 160, normal: 1.7, tile: 1.2 },
  cobertura: { base: 160, normal: 3.0, tile: 2.4 },
  predio: { base: 320, normal: 1.6, tile: 13 },
  flor: { base: 224, normal: 2.3, tile: 1.15 },
  nenufar: { base: 160, normal: 1.8, tile: 2.0 },
  carpa: { base: 160, normal: 2.0, tile: 0.55 },
  placa: { base: 160, normal: 2.0, tile: 1.7 },
  letras: { base: 160, normal: 1.2, tile: 1.8 },
  vidro: { base: 160, normal: 0.7, tile: 3.2 },
  aguaNormal: { base: 320, normal: 2.6, tile: 5.5 },
};

const cacheGeradas = new Map();
let tempoGeracaoTotal = 0;

// Gera (com cache) albedo + detalhe (normal RGB + roughness no alfa).
// fatorTamanho 0.5 = camada baixa (metade da resolução, 1/4 da memória).
export function gerarTextura(tipo, fatorTamanho = 1) {
  const meta = TIPOS_TEXTURA[tipo];
  if (!meta || !RECEITAS[tipo]) throw new Error(`textura desconhecida: ${tipo}`);
  const tamanho = Math.max(128, Math.round(meta.base * fatorTamanho));
  const chave = `${tipo}:${tamanho}`;
  if (cacheGeradas.has(chave)) return cacheGeradas.get(chave);
  const inicio = performance.now();
  const tela = new Tela(tamanho,
    7331 + tipo.length * 131 + tipo.charCodeAt(0) * 17);
  RECEITAS[tipo](tela, tamanho / meta.base);
  // detalhe: normal do heightmap (wrap) + roughness no alfa
  const detalhe = new Uint8ClampedArray(tamanho * tamanho * 4);
  const h = tela.altura;
  const forca = meta.normal;
  for (let y = 0; y < tamanho; y++) {
    const yCima = (y === 0 ? tamanho - 1 : y - 1) * tamanho;
    const yBaixo = (y === tamanho - 1 ? 0 : y + 1) * tamanho;
    const yMeio = y * tamanho;
    for (let x = 0; x < tamanho; x++) {
      const i = (yMeio + x) * 4;
      const xEsq = x === 0 ? tamanho - 1 : x - 1;
      const xDir = x === tamanho - 1 ? 0 : x + 1;
      const dx = (h[yMeio + xEsq] - h[yMeio + xDir]) * forca;
      const dy = (h[yCima + x] - h[yBaixo + x]) * forca;
      const inv = 1 / Math.hypot(dx, dy, 1);
      detalhe[i] = (dx * inv * 0.5 + 0.5) * 255;
      detalhe[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      detalhe[i + 2] = (inv * 0.5 + 0.5) * 255;
      detalhe[i + 3] = Math.max(0, Math.min(1, tela.rough[y * tamanho + x])) * 255;
    }
  }
  const resultado = {
    tipo, tamanho, tile: meta.tile,
    albedo: tela.albedo, detalhe,
    tempoMs: performance.now() - inicio,
  };
  tempoGeracaoTotal += resultado.tempoMs;
  cacheGeradas.set(chave, resultado);
  return resultado;
}

// Gera todas em etapas (não trava o loading): chama onProgresso(0..1)
// entre texturas e cede o frame. Resolve com as estatísticas.
export async function prepararTexturas(tipos, fatorTamanho, onProgresso) {
  const inicio = performance.now();
  for (let i = 0; i < tipos.length; i++) {
    gerarTextura(tipos[i], fatorTamanho);
    if (onProgresso) onProgresso((i + 1) / tipos.length, tipos[i]);
    if (i % 3 === 2) {
      await new Promise((resolve) =>
        (typeof requestAnimationFrame === "function"
          ? requestAnimationFrame(resolve)
          : setTimeout(resolve, 0)));
    }
  }
  return {
    ...estatisticasTexturas(),
    tempoParedeMs: performance.now() - inicio,
  };
}

export function estatisticasTexturas() {
  let pixels = 0;
  for (const tex of cacheGeradas.values()) pixels += tex.tamanho * tex.tamanho;
  // 2 texturas RGBA por tipo + mipmaps (+1/3)
  const memoriaMB = pixels * 2 * 4 * (4 / 3) / (1024 * 1024);
  return {
    quantidade: cacheGeradas.size,
    memoriaMB: Math.round(memoriaMB * 10) / 10,
    tempoGeracaoMs: Math.round(tempoGeracaoTotal),
  };
}

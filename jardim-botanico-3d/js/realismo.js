// Realismo procedural (v2): as 12 palavras-chave do Reel aplicadas sem
// nenhum asset de terceiro. O GLB da v1 nao traz UVs (so a placa), entao
// noise/normal/roughness sao amostrados de forma triplanar em espaco de
// mundo, a partir de texturas geradas em canvas aqui mesmo. Tudo entra
// por onBeforeCompile nos MeshStandardMaterial existentes: se algo
// falhar, o material original da v1 continua valendo (try/catch fora).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Uniforms compartilhados: um objeto so, atualizado pelo main.js.
export const realismoUniforms = {
  uTempoReal: { value: 0 },
  uTardeReal: { value: 0 },
  uDirSolReal: { value: new THREE.Vector3(0.55, 0.75, 0.35).normalize() },
  uCorSolReal: { value: new THREE.Color(0xfff2dc) },
};

// ------------------------------------------------------------ ruido tileavel
function latticeAleatorio(n, semente) {
  let s = semente >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const grade = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) grade[i] = rand();
  return grade;
}

// value noise com wrap (tileavel) amostrado em [0,1)
function amostrarRuido(grade, n, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const p = (a, b) => grade[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
  return (
    p(xi, yi) * (1 - u) * (1 - v) + p(xi + 1, yi) * u * (1 - v) +
    p(xi, yi + 1) * (1 - u) * v + p(xi + 1, yi + 1) * u * v
  );
}

function fbmTileavel(tamanho, semente, oitavas = 4, base = 4) {
  const grades = [];
  for (let o = 0; o < oitavas; o++) {
    grades.push(latticeAleatorio(base * 2 ** o, semente + o * 7919));
  }
  const saida = new Float32Array(tamanho * tamanho);
  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      let soma = 0, amp = 0.55, total = 0;
      for (let o = 0; o < oitavas; o++) {
        const n = base * 2 ** o;
        soma += amp * amostrarRuido(grades[o], n, (x / tamanho) * n, (y / tamanho) * n);
        total += amp;
        amp *= 0.55;
      }
      saida[y * tamanho + x] = soma / total;
    }
  }
  return saida;
}

// Heightmaps por tipo de superficie (tudo procedural, tileavel).
function heightmap(tipo, tamanho = 256) {
  const fbm = fbmTileavel(tamanho, 1234 + tipo.length * 131, 4, 4);
  const fino = fbmTileavel(tamanho, 987 + tipo.length * 57, 3, 32);
  const h = new Float32Array(tamanho * tamanho);
  const gradeCasca = tipo === "casca" ? latticeAleatorio(64, 555) : null;
  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      const i = y * tamanho + x;
      const u = x / tamanho, v = y / tamanho;
      let valor = fbm[i];
      if (tipo === "madeira") {
        // veios: faixas senoidais deformadas pelo fbm
        valor = 0.5 + 0.5 * Math.sin((u * 9 + fbm[i] * 1.6) * Math.PI * 2);
        valor = valor * 0.75 + fino[i] * 0.25;
      } else if (tipo === "casca") {
        // sulcos verticais esticados
        const esticado = amostrarRuido(gradeCasca, 64, u * 64, v * 6);
        valor = esticado * 0.7 + fino[i] * 0.3;
      } else if (tipo === "pedra") {
        valor = Math.pow(fbm[i], 1.4) * 0.8 + fino[i] * 0.2;
      } else if (tipo === "grama" || tipo === "folha") {
        valor = fino[i] * 0.75 + fbm[i] * 0.25;
      } else if (tipo === "saibro") {
        valor = Math.pow(fino[i], 1.8);
      }
      h[i] = valor;
    }
  }
  return h;
}

// Textura de detalhe: RGB = normal map (do heightmap), A = variacao de
// roughness. Uma textura so, amostrada triplanar no shader.
const cacheDetalhe = new Map();
function texturaDetalhe(tipo) {
  if (cacheDetalhe.has(tipo)) return cacheDetalhe.get(tipo);
  const tamanho = 256;
  const h = heightmap(tipo, tamanho);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = tamanho;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(tamanho, tamanho);
  const em = (x, y) =>
    h[(((y % tamanho) + tamanho) % tamanho) * tamanho +
      (((x % tamanho) + tamanho) % tamanho)];
  const forca = tipo === "casca" ? 3.2 : tipo === "madeira" ? 2.2 : 1.6;
  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      const i = (y * tamanho + x) * 4;
      const dx = (em(x - 1, y) - em(x + 1, y)) * forca;
      const dy = (em(x, y - 1) - em(x, y + 1)) * forca;
      const inv = 1 / Math.hypot(dx, dy, 1);
      img.data[i] = (dx * inv * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      img.data[i + 2] = (inv * 0.5 + 0.5) * 255;
      // roughness: alto = mais aspero; correlacionado ao relevo
      img.data[i + 3] = 140 + h[y * tamanho + x] * 115;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cacheDetalhe.set(tipo, tex);
  return tex;
}

// Textura de ruido de cor (duas escalas sao combinadas no shader).
let texturaRuidoCor = null;
function ruidoCor() {
  if (texturaRuidoCor) return texturaRuidoCor;
  const tamanho = 256;
  const fbm = fbmTileavel(tamanho, 4242, 5, 4);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = tamanho;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(tamanho, tamanho);
  for (let i = 0; i < tamanho * tamanho; i++) {
    const v = Math.round(fbm[i] * 255);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  texturaRuidoCor = new THREE.CanvasTexture(canvas);
  texturaRuidoCor.wrapS = texturaRuidoCor.wrapT = THREE.RepeatWrapping;
  texturaRuidoCor.anisotropy = 4;
  return texturaRuidoCor;
}

// ------------------------------------------------------- parametros por material
// escala: repeticoes por metro (triplanar). corVar: quanto o ruido mexe
// na cor. normal: forca do normal map. roughVar: variacao do roughness
// map. sss: translucidez de folha. rim: fresnel de borda. aoChao: AO de
// contato perto do chao. molhado: escurece e alisa perto de fonte/lago.
// caustics: padrao de luz na agua projetado (areia/pedra/agua da fonte).
const PARAMS = {
  Grama:        { tipo: "grama",  escala: 0.16, corVar: 0.34, normal: 0.35, roughVar: 0.12 },
  GramaClara:   { tipo: "grama",  escala: 0.2,  corVar: 0.3,  normal: 0.35, roughVar: 0.12 },
  GramaEscura:  { tipo: "grama",  escala: 0.14, corVar: 0.36, normal: 0.4,  roughVar: 0.12 },
  Saibro:       { tipo: "saibro", escala: 0.55, corVar: 0.3,  normal: 0.7,  roughVar: 0.18 },
  Areia:        { tipo: "saibro", escala: 0.6,  corVar: 0.22, normal: 0.6,  roughVar: 0.15, caustics: 0.5, molhado: 0.7 },
  Madeira:      { tipo: "madeira", escala: 0.5, corVar: 0.38, normal: 0.9,  roughVar: 0.25, aoChao: 0.5 },
  Pedra:        { tipo: "pedra",  escala: 0.4,  corVar: 0.3,  normal: 0.85, roughVar: 0.3,  aoChao: 0.55, molhado: 1, caustics: 0.35 },
  Concreto:     { tipo: "pedra",  escala: 0.3,  corVar: 0.18, normal: 0.5,  roughVar: 0.2,  aoChao: 0.5 },
  Tronco:       { tipo: "casca",  escala: 0.7,  corVar: 0.42, normal: 1.2,  roughVar: 0.2,  aoChao: 0.7 },
  Folha:        { tipo: "folha",  escala: 0.85, corVar: 0.4,  normal: 0.55, roughVar: 0.3,  sss: 0.85, rim: 0.35, aoChao: 0.45, rough: 0.68 },
  FolhaClara:   { tipo: "folha",  escala: 0.85, corVar: 0.38, normal: 0.55, roughVar: 0.3,  sss: 1.0,  rim: 0.4,  aoChao: 0.4,  rough: 0.62 },
  Araucaria:    { tipo: "folha",  escala: 0.7,  corVar: 0.36, normal: 0.6,  roughVar: 0.3,  sss: 0.7,  rim: 0.3,  aoChao: 0.4,  rough: 0.72 },
  Buxo:         { tipo: "folha",  escala: 1.1,  corVar: 0.42, normal: 0.7,  roughVar: 0.28, sss: 0.55, rim: 0.25, aoChao: 0.65, rough: 0.7 },
  Ferro:        { tipo: "pedra",  escala: 0.8,  corVar: 0.16, normal: 0.3,  roughVar: 0.35, aoChao: 0.4 },
  FerroBranco:  { tipo: "pedra",  escala: 0.8,  corVar: 0.1,  normal: 0.25, roughVar: 0.3,  rim: 0.2 },
  Bronze:       { tipo: "pedra",  escala: 0.9,  corVar: 0.2,  normal: 0.35, roughVar: 0.35 },
  Predio:       { tipo: "pedra",  escala: 0.12, corVar: 0.14, normal: 0.2,  roughVar: 0.15 },
  PredioAzul:   { tipo: "pedra",  escala: 0.12, corVar: 0.14, normal: 0.2,  roughVar: 0.15 },
  CoberturaEscura: { tipo: "saibro", escala: 0.5, corVar: 0.16, normal: 0.4, roughVar: 0.25 },
  AguaFonte:    { tipo: "pedra",  escala: 0.4,  corVar: 0.05, normal: 0.15, roughVar: 0.1,  caustics: 1 },
  Carpa:        { tipo: "folha",  escala: 1.2,  corVar: 0.25, normal: 0.3,  roughVar: 0.3,  rim: 0.3 },
  CarpaBranca:  { tipo: "folha",  escala: 1.2,  corVar: 0.2,  normal: 0.3,  roughVar: 0.3,  rim: 0.3 },
};
const FLORES = ["FlorAmarela", "FlorBranca", "FlorLilas", "FlorRosa", "FlorVermelha"];
for (const flor of FLORES) {
  PARAMS[flor] = { tipo: "folha", escala: 1.4, corVar: 0.3, normal: 0.4, roughVar: 0.25, sss: 0.45, rim: 0.3, rough: 0.55 };
}

const GLSL_COMUM = /* glsl */ `
  uniform sampler2D uRuidoCor;
  uniform sampler2D uDetalhe;
  uniform float uEscala;
  uniform float uCorVar;
  uniform float uNormalForca;
  uniform float uRoughVar;
  uniform float uSss;
  uniform float uRim;
  uniform float uAoChao;
  uniform float uMolhado;
  uniform float uCaustics;
  uniform float uTempoReal;
  uniform float uTardeReal;
  uniform vec3 uDirSolReal;
  uniform vec3 uCorSolReal;
  varying vec3 vRealMundo;
  varying vec3 vRealNormal;

  vec3 pesosTri(vec3 n) {
    vec3 w = pow(abs(n), vec3(4.0));
    return w / max(w.x + w.y + w.z, 0.0001);
  }
  vec4 amostraTri(sampler2D tex, vec3 p, vec3 n) {
    vec3 w = pesosTri(n);
    return texture2D(tex, p.zy) * w.x
         + texture2D(tex, p.xz) * w.y
         + texture2D(tex, p.xy) * w.z;
  }
  // causticas classicas iterativas (padrao de luz refratada na agua)
  float caustica(vec2 uv, float tempo) {
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float t = tempo * (1.0 - (3.5 / float(n + 1)));
      i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten),
                             p.y / (cos(i.y + t) / inten)));
    }
    c /= 4.0;
    c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 7.0);
  }
  float mascaraMolhado(vec3 p) {
    float dFonte = distance(p.xz, vec2(0.0, 40.0));
    vec2 q = (p.xz - vec2(66.0, 6.0)) / vec2(38.0, 26.0);
    float dLago = length(q);
    float perto = max(smoothstep(11.0, 7.0, dFonte),
                      smoothstep(1.18, 0.98, dLago));
    return perto * smoothstep(2.6, 0.4, p.y);
  }
`;

// Aplica o pacote de realismo num material padrao do GLB (por nome).
// Retorna true se aplicou. Qualquer erro: material fica como na v1.
export function melhorarMaterial(material) {
  const p = PARAMS[material.name];
  if (!p || material.userData.realismo) return false;
  material.userData.realismo = true;
  if (p.rough !== undefined) material.roughness = p.rough;
  const uniformsPropios = {
    uRuidoCor: { value: ruidoCor() },
    uDetalhe: { value: texturaDetalhe(p.tipo) },
    uEscala: { value: p.escala },
    uCorVar: { value: p.corVar },
    uNormalForca: { value: p.normal },
    uRoughVar: { value: p.roughVar },
    uSss: { value: p.sss || 0 },
    uRim: { value: p.rim || 0 },
    uAoChao: { value: p.aoChao || 0 },
    uMolhado: { value: p.molhado || 0 },
    uCaustics: { value: p.caustics || 0 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniformsPropios, realismoUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",
        "#include <common>\nvarying vec3 vRealMundo;\nvarying vec3 vRealNormal;")
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        vRealMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRealNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + GLSL_COMUM)
      // 1) procedural noise na cor, duas escalas (mancha larga + grao)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 nMundo = normalize(vRealNormal);
          float larga = amostraTri(uRuidoCor, vRealMundo * uEscala * 0.14, nMundo).r;
          float grao = amostraTri(uRuidoCor, vRealMundo * uEscala, nMundo).r;
          float variacao = (larga - 0.5) * 1.15 + (grao - 0.5) * 0.85;
          diffuseColor.rgb *= 1.0 + variacao * uCorVar;
          // compensacao leve de saturacao para o ACES nao lavar o verde
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1.07);
          if (uMolhado > 0.0) {
            diffuseColor.rgb *= 1.0 - mascaraMolhado(vRealMundo) * uMolhado * 0.32;
          }
        }`)
      // 3) roughness map triplanar (+ pedra/areia molhada alisa)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          vec4 det = amostraTri(uDetalhe, vRealMundo * uEscala, normalize(vRealNormal));
          roughnessFactor = clamp(
            roughnessFactor + (det.a - 0.72) * uRoughVar * 2.0, 0.04, 1.0);
          if (uMolhado > 0.0) {
            roughnessFactor = mix(roughnessFactor, 0.16,
              mascaraMolhado(vRealMundo) * uMolhado * 0.85);
          }
        }`)
      // 2) normal mapping triplanar (aproximacao em frame tangente)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec3 nMundo = normalize(vRealNormal);
          vec3 nTex = amostraTri(uDetalhe, vRealMundo * uEscala, nMundo).rgb * 2.0 - 1.0;
          vec3 eixo = abs(nMundo.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 tangente = normalize(cross(eixo, nMundo));
          vec3 bitangente = cross(nMundo, tangente);
          vec3 perturbada = normalize(
            tangente * nTex.x * uNormalForca +
            bitangente * nTex.y * uNormalForca +
            nMundo * max(nTex.z, 0.25));
          normal = normalize((viewMatrix * vec4(perturbada, 0.0)).xyz);
        }`)
      // 4) AO de contato perto do chao (indireto) — SSAO so no alto
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        if (uAoChao > 0.0) {
          float ao = mix(1.0 - uAoChao * 0.55, 1.0,
                         smoothstep(0.0, 2.4, vRealMundo.y));
          reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= ao;
        }`)
      // 6) SSS falso de folha + 9) fresnel rim + 8) caustics
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec3 nMundo = normalize(vRealNormal);
          vec3 vista = normalize(cameraPosition - vRealMundo);
          if (uSss > 0.0) {
            float contraLuz = pow(clamp(dot(-vista, uDirSolReal), 0.0, 1.0), 3.0);
            float wrap = clamp(dot(nMundo, uDirSolReal) * 0.5 + 0.5, 0.0, 1.0);
            totalEmissiveRadiance += diffuseColor.rgb * uCorSolReal *
              contraLuz * wrap * uSss * 0.55;
          }
          if (uRim > 0.0) {
            float fresnel = pow(1.0 - clamp(dot(nMundo, vista), 0.0, 1.0), 3.0);
            totalEmissiveRadiance += uCorSolReal * fresnel * uRim * 0.22;
          }
          if (uCaustics > 0.0) {
            float padrao = caustica(vRealMundo.xz * 0.045, uTempoReal * 0.55);
            float mascara = max(mascaraMolhado(vRealMundo),
                                step(0.99, uCaustics));
            totalEmissiveRadiance += vec3(0.75, 0.95, 1.0) * padrao *
              uCaustics * mascara * (1.0 - uTardeReal * 0.75) * 0.5;
          }
        }`);
  };
  // um programa so para todos os materiais melhorados (params via uniforms)
  material.customProgramCacheKey = () => "realismo-v2";
  material.needsUpdate = true;
  return true;
}

// Vidro da estufa/galeria: fresnel rim reforcado + brilho do entardecer
// (o MeshPhysicalMaterial ja tem fresnel fisico; aqui soma o rim quente
// que alimenta o bloom no alto e o glow barato no medio).
export function melhorarVidro(material) {
  if (material.userData.realismo) return false;
  material.userData.realismo = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, realismoUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>",
        "#include <common>\nvarying vec3 vRealMundo;\nvarying vec3 vRealNormal;")
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        vRealMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRealNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uTardeReal;
        uniform vec3 uDirSolReal;
        uniform vec3 uCorSolReal;
        varying vec3 vRealMundo;
        varying vec3 vRealNormal;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec3 vista = normalize(cameraPosition - vRealMundo);
          float fresnel = pow(1.0 - abs(dot(normalize(vRealNormal), vista)), 3.0);
          float reflexoSol = pow(clamp(
            dot(reflect(-uDirSolReal, normalize(vRealNormal)), vista),
            0.0, 1.0), 60.0);
          totalEmissiveRadiance += uCorSolReal * (fresnel * 0.16 + reflexoSol * 0.9);
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * fresnel * uTardeReal * 0.35;
        }`);
  };
  material.customProgramCacheKey = () => "realismo-vidro-v2";
  material.needsUpdate = true;
  return true;
}

// ------------------------------------------------- sombras de contato (blobs)
// Discos radiais suaves sob estruturas: AO barato que funciona em
// qualquer qualidade, somando com a sombra direcional.
function texturaRadial() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, "rgba(10,26,14,0.85)");
  g.addColorStop(0.62, "rgba(10,26,14,0.42)");
  g.addColorStop(1, "rgba(10,26,14,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function criarSombrasContato() {
  const material = new THREE.MeshBasicMaterial({
    map: texturaRadial(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const grupo = new THREE.Group();
  grupo.name = "Realismo_SombrasContato";
  // [x, z, raioX, raioZ] em coordenadas glTF (z = sul positivo)
  const manchas = [
    [0, -26, 30, 19],     // estufa
    [0, 40, 10.5, 10.5],  // fonte
    [-30, -52, 22, 13],   // galeria (arco atras, lado oeste)
    [30, -52, 22, 13],    // galeria lado leste
    [0, -58, 26, 12],     // galeria fundo
    [0, 88, 13, 5],       // entrada/portoes
    [-66, 6, 30, 40],     // bosque oeste (massa de arvores)
    [66, 6, 44, 32],      // margem do lago/bosque leste
    [-52, 34, 20, 26],    // sensacoes
    [0, 64, 20, 26],      // canteiros centrais (sutil, sob o parterre)
  ];
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  for (const [x, z, rx, rz] of manchas) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, 0.06, z);
    m.scale.set(rx, 1, rz);
    m.renderOrder = 1;
    grupo.add(m);
  }
  grupo.userData.material = material;
  return grupo;
}

// ------------------------------------------- entardecer: glow + cones de luz
// Posicoes dos postes (mesma conta do build_scene.py, convertida p/ glTF).
export function posicoesLampadas() {
  const pos = [];
  for (let y = -80; y <= 2; y += 13) pos.push([-5.6, -y], [5.6, -y]);
  for (let x = -36; x <= 36; x += 18) if (Math.abs(x) > 8) pos.push([x, 35.6]);
  for (let i = 0; i < 10; i++) {
    const a = (2 * Math.PI * i) / 10;
    pos.push([66 + 45 * Math.cos(a), 6 - 31 * Math.sin(a)]);
  }
  return pos; // [x, z], lampada a 4,45 m de altura
}

function texturaGlow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255,214,150,1)");
  g.addColorStop(0.28, "rgba(255,178,92,0.55)");
  g.addColorStop(1, "rgba(255,160,70,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

// Glow barato (medio/baixo no entardecer, no lugar do bloom): pontos
// aditivos nas lampadas + sprite grande na estufa acesa.
export function criarGlowEntardecer() {
  const grupo = new THREE.Group();
  grupo.name = "Realismo_Glow";
  const pos = posicoesLampadas();
  const posicoes = new Float32Array(pos.length * 3);
  pos.forEach(([x, z], i) => {
    posicoes[i * 3] = x;
    posicoes[i * 3 + 1] = 4.45;
    posicoes[i * 3 + 2] = z;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
  const matPontos = new THREE.PointsMaterial({
    map: texturaGlow(),
    size: 5.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const pontos = new THREE.Points(geo, matPontos);
  pontos.frustumCulled = false;
  grupo.add(pontos);

  const matEstufa = new THREE.SpriteMaterial({
    map: texturaGlow(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spriteEstufa = new THREE.Sprite(matEstufa);
  spriteEstufa.position.set(0, 10, -26);
  spriteEstufa.scale.set(64, 30, 1);
  grupo.add(spriteEstufa);
  grupo.userData = { matPontos, matEstufa };
  return grupo;
}

// Cones de luz volumetricos discretos sob os postes (so entardecer).
// Geometria fundida num draw call; shader com fade vertical e de borda.
export function criarConesLuz() {
  const pos = posicoesLampadas();
  const partes = pos.map(([x, z]) => {
    const cone = new THREE.ConeGeometry(2.6, 4.45, 14, 1, true);
    cone.translate(x, 2.22, z);
    return cone;
  });
  const geo = mergeGeometries(partes);
  partes.forEach((p) => p.dispose());
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uForca: { value: 0 },
      uCor: { value: new THREE.Color(0xffb45e) },
    },
    vertexShader: `
      varying vec2 vUvCone;
      varying vec3 vNormalCone;
      varying vec3 vMundoCone;
      void main() {
        vUvCone = uv;
        vNormalCone = normalize(mat3(modelMatrix) * normal);
        vec4 mundo = modelMatrix * vec4(position, 1.0);
        vMundoCone = mundo.xyz;
        gl_Position = projectionMatrix * viewMatrix * mundo;
      }`,
    fragmentShader: `
      uniform float uForca;
      uniform vec3 uCor;
      varying vec2 vUvCone;
      varying vec3 vNormalCone;
      varying vec3 vMundoCone;
      void main() {
        vec3 vista = normalize(cameraPosition - vMundoCone);
        float borda = abs(dot(normalize(vNormalCone), vista));
        float vertical = smoothstep(0.0, 0.55, vUvCone.y) *
                         smoothstep(1.0, 0.72, vUvCone.y);
        float alfa = uForca * vertical * pow(borda, 1.6) * 0.16;
        gl_FragColor = vec4(uCor, alfa);
      }`,
  });
  const malha = new THREE.Mesh(geo, material);
  malha.name = "Realismo_ConesLuz";
  malha.frustumCulled = false;
  malha.renderOrder = 4;
  return malha;
}

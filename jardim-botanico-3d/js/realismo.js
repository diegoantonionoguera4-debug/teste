// Realismo + texturas procedurais (v2/v3): as 12 palavras-chave e o
// passe de texturas visível em toda a cena, sem nenhum asset de
// terceiro. O GLB não traz UVs (só a placa), então albedo, normal e
// roughness (gerados em texturas.js) são amostrados de forma triplanar
// em espaço de mundo, via onBeforeCompile nos MeshStandardMaterial.
// Se algo falhar, o material original continua valendo (try/catch fora).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  gerarTextura, prepararTexturas, estatisticasTexturas, TIPOS_TEXTURA,
} from "./texturas.js";

export { estatisticasTexturas };

// Uniforms compartilhados: um objeto só, atualizado pelo main.js.
export const realismoUniforms = {
  uTempoReal: { value: 0 },
  uTardeReal: { value: 0 },
  uDirSolReal: { value: new THREE.Vector3(0.55, 0.75, 0.35).normalize() },
  uCorSolReal: { value: new THREE.Color(0xfff2dc) },
};

// Qualidade das texturas: camada baixa gera metade da resolução
// (1/4 da memória); anisotropia no máximo suportado até 8 para o chão
// não borrar em ângulo rasante.
let fatorTextura = 1;
let anisotropiaTextura = 8;
export function configurarTexturas({ qualidade = 1, anisotropiaMax = 8 } = {}) {
  fatorTextura = qualidade === 0 ? 0.5 : 1;
  anisotropiaTextura = Math.max(1, Math.min(8, anisotropiaMax || 8));
}

// Gera todas as texturas em etapas durante o loading (com progresso).
export async function prepararTodasTexturas(onProgresso) {
  const stats = await prepararTexturas(
    Object.keys(TIPOS_TEXTURA), fatorTextura, onProgresso);
  console.info(
    `[jardim] texturas: ${stats.quantidade} tipos, ` +
    `${stats.memoriaMB} MB na GPU (com mipmaps), ` +
    `geração ${stats.tempoGeracaoMs} ms`);
  return stats;
}

const cacheCanvasTex = new Map();
function texturaCanvas(tipo, canal) {
  const chave = `${tipo}:${canal}:${fatorTextura}`;
  if (cacheCanvasTex.has(chave)) return cacheCanvasTex.get(chave);
  const gerada = gerarTextura(tipo, fatorTextura);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = gerada.tamanho;
  const ctx = canvas.getContext("2d");
  const dados = canal === "albedo" ? gerada.albedo : gerada.detalhe;
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(dados), gerada.tamanho, gerada.tamanho),
    0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropiaTextura;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (canal === "albedo") tex.colorSpace = THREE.SRGBColorSpace;
  cacheCanvasTex.set(chave, tex);
  return tex;
}

// Normal map da água do lago (duas camadas rolando no shader do main).
export function texturaNormalAgua() {
  return texturaCanvas("aguaNormal", "detalhe");
}

// ------------------------------------------- parâmetros por material/objeto
// tipo: receita em texturas.js. escala: repetições por metro (1/tile
// físico, ajustável). albedo: força da troca da cor chapada pela
// textura. modo: 0 substitui (× tintura), 1 multiplica o tom do
// material, 2 carpa (máscara de manchas), 3 flor (máscara de pétala).
// normal/rough: força do normal map e do roughness map. sss/rim/aoChao/
// molhado/caustics/fluxo: efeitos da v2 mantidos.
const BASE = {
  Grama:        { tipo: "grama", tintura: [0.86, 1.04, 0.8], albedo: 0.94, normal: 0.85, rough: 0.85, corVar: 0.16 },
  GramaClara:   { tipo: "grama", tintura: [1.12, 1.16, 0.82], albedo: 0.94, normal: 0.85, rough: 0.85, corVar: 0.15 },
  GramaEscura:  { tipo: "grama", tintura: [0.62, 0.82, 0.6], albedo: 0.94, normal: 0.9, rough: 0.85, corVar: 0.16 },
  Saibro:       { tipo: "saibro", albedo: 0.96, normal: 1.15, rough: 0.9, corVar: 0.12 },
  Areia:        { tipo: "saibro", tintura: [1.22, 1.14, 0.92], albedo: 0.95, normal: 1.0, rough: 0.9, corVar: 0.1, caustics: 0.5, molhado: 0.7 },
  Madeira:      { tipo: "madeira", albedo: 0.96, normal: 1.1, rough: 0.9, corVar: 0.12, aoChao: 0.5 },
  Pedra:        { tipo: "pedraBloco", albedo: 0.97, normal: 1.25, rough: 0.92, corVar: 0.1, aoChao: 0.55, molhado: 1, caustics: 0.35 },
  Concreto:     { tipo: "concreto", albedo: 0.94, normal: 0.8, rough: 0.9, corVar: 0.1, aoChao: 0.5 },
  Tronco:       { tipo: "casca", albedo: 0.97, normal: 1.35, rough: 0.92, corVar: 0.14, aoChao: 0.7 },
  Folha:        { tipo: "copa", albedo: 0.96, normal: 1.05, rough: 0.85, corVar: 0.14, sss: 0.85, rim: 0.35, aoChao: 0.45 },
  FolhaClara:   { tipo: "copa", tintura: [1.14, 1.18, 0.9], albedo: 0.96, normal: 1.05, rough: 0.85, corVar: 0.13, sss: 1.0, rim: 0.4, aoChao: 0.4 },
  Araucaria:    { tipo: "araucariaCopa", albedo: 0.97, normal: 1.15, rough: 0.88, corVar: 0.12, sss: 0.7, rim: 0.3, aoChao: 0.4 },
  Buxo:         { tipo: "buxo", albedo: 0.97, normal: 1.1, rough: 0.88, corVar: 0.13, sss: 0.55, rim: 0.25, aoChao: 0.65 },
  Ferro:        { tipo: "metalEscuro", albedo: 0.94, normal: 0.8, rough: 0.9, corVar: 0.1, aoChao: 0.4 },
  FerroBranco:  { tipo: "metalBranco", albedo: 0.94, normal: 0.7, rough: 0.9, corVar: 0.07, rim: 0.2 },
  Bronze:       { tipo: "bronze", albedo: 0.95, normal: 0.85, rough: 0.9, corVar: 0.1 },
  Predio:       { tipo: "predio", tintura: [0.92, 0.98, 1.04], albedo: 0.97, normal: 0.7, rough: 0.92, corVar: 0.06 },
  PredioAzul:   { tipo: "predio", tintura: [0.72, 0.86, 1.08], albedo: 0.97, normal: 0.7, rough: 0.92, corVar: 0.06 },
  CoberturaEscura: { tipo: "cobertura", tintura: [0.72, 0.74, 0.8], albedo: 0.96, normal: 1.2, rough: 0.9, corVar: 0.1 },
  AguaFonte:    { tipo: "aguaNormal", albedo: 0.55, normal: 0.7, rough: 0.7, corVar: 0.04, caustics: 1, fluxo: 0.5 },
  Carpa:        { tipo: "carpa", modo: 2, albedo: 0.96, normal: 0.9, rough: 0.85, corVar: 0.08, rim: 0.3 },
  CarpaBranca:  { tipo: "carpa", modo: 2, albedo: 0.96, normal: 0.9, rough: 0.85, corVar: 0.08, rim: 0.3 },
};
for (const flor of ["FlorAmarela", "FlorBranca", "FlorLilas", "FlorRosa", "FlorVermelha"]) {
  BASE[flor] = { tipo: "flor", modo: 3, albedo: 0.97, normal: 1.0, rough: 0.85, corVar: 0.1, sss: 0.45, rim: 0.3 };
}

// Variações por objeto: o mesmo material do GLB veste coisas diferentes
// (cachepô de cerâmica com material Madeira, pedras do lago sem junta…).
function resolverParams(materialNome, objetoNome) {
  const base = BASE[materialNome];
  if (!base) return null;
  const nome = objetoNome || "";
  const troca = (extra) => ({ ...base, ...extra });
  if (nome === "Lago_Pedras") return troca({ tipo: "rocha", caustics: 0.45 });
  if (nome === "Sensacoes_Cachepos") return troca({ tipo: "ceramica", aoChao: 0.6 });
  if (nome === "Entrada_PlacaFundo") return troca({ tipo: "placa", sss: 0, rim: 0 });
  if (nome === "Entrada_PlacaTexto") return troca({ tipo: "letras", albedo: 0.9 });
  if (nome === "Lago_Nenufares") return troca({ tipo: "nenufar", sss: 0.5 });
  if (nome === "Lago_Pista") return troca({ tipo: "pista" });
  if (nome === "Sensacoes_Caminho") return troca({ tipo: "terra", tintura: [1.08, 1.0, 0.88] });
  if (nome === "Galeria_Caminho") return troca({ tipo: "pedraBloco", molhado: 0.25, caustics: 0 });
  if (nome === "Bosque_Troncos") return troca({ tipo: "cascaAraucaria" });
  if (nome.startsWith("Estufa_Plantas") || nome.startsWith("Galeria_Plantas") ||
      nome.startsWith("Sensacoes_Ervas")) {
    return troca({ tipo: "folhaLarga" });
  }
  if (nome === "Pergolado_Trepadeira" || nome === "Jardim_Folhagem") {
    return troca({ tipo: "copa" });
  }
  if (nome === "Estufa_Espelho" || nome === "Fonte_Agua") {
    return troca({ fluxo: 0.06, albedo: 0.4 });
  }
  if (nome === "Fonte_Jatos") return troca({ fluxo: 0.85, albedo: 0.65 });
  if (nome === "Terreno_Manchas") return troca({ tintura: [1.2, 1.12, 0.72] });
  if (nome === "Jardim_Parterre") return troca({ tintura: [1.05, 1.18, 0.85] });
  return base;
}

const GLSL_COMUM = /* glsl */ `
  uniform sampler2D uAlbedo;
  uniform sampler2D uDetalhe;
  uniform float uEscala;
  uniform float uAlbedoForca;
  uniform float uAlbedoModo;
  uniform vec3 uTintura;
  uniform float uCorVar;
  uniform float uNormalForca;
  uniform float uRoughForca;
  uniform float uSss;
  uniform float uRim;
  uniform float uAoChao;
  uniform float uMolhado;
  uniform float uCaustics;
  uniform float uFluxo;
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

// Aplica textura + realismo num material do GLB (por nome do material e
// do objeto). Retorna true se aplicou; erro = material original vale.
export function melhorarMaterial(material, objetoNome = "") {
  const p = resolverParams(material.name, objetoNome);
  if (!p || material.userData.realismo) return false;
  material.userData.realismo = true;
  const tile = TIPOS_TEXTURA[p.tipo].tile;
  const uniformsPropios = {
    uAlbedo: { value: texturaCanvas(p.tipo, "albedo") },
    uDetalhe: { value: texturaCanvas(p.tipo, "detalhe") },
    uEscala: { value: (p.escala || 1) / tile },
    uAlbedoForca: { value: p.albedo },
    uAlbedoModo: { value: p.modo || 0 },
    uTintura: { value: new THREE.Vector3(...(p.tintura || [1, 1, 1])) },
    uCorVar: { value: p.corVar },
    uNormalForca: { value: p.normal },
    uRoughForca: { value: p.rough },
    uSss: { value: p.sss || 0 },
    uRim: { value: p.rim || 0 },
    uAoChao: { value: p.aoChao || 0 },
    uMolhado: { value: p.molhado || 0 },
    uCaustics: { value: p.caustics || 0 },
    uFluxo: { value: p.fluxo || 0 },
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
      // albedo procedural triplanar (a textura que se lê) + variação
      // larga de cor por cima, p/ quebrar a repetição do tile
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 nMundo = normalize(vRealNormal);
          vec3 posTex = vRealMundo * uEscala;
          posTex.y += uTempoReal * uFluxo;
          vec4 tex = amostraTri(uAlbedo, posTex, nMundo);
          float lumTex = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 corFinal;
          if (uAlbedoModo > 2.5) {
            // flor: alfa = máscara (pétala 1, centro ~0,55, folha 0)
            float petala = smoothstep(0.75, 0.95, tex.a);
            float centro = smoothstep(0.32, 0.58, tex.a) * (1.0 - petala);
            corFinal = tex.rgb;
            corFinal = mix(corFinal,
              diffuseColor.rgb * (0.5 + lumTex * 0.95), petala);
            corFinal = mix(corFinal, vec3(0.42, 0.3, 0.1), centro);
          } else if (uAlbedoModo > 1.5) {
            // carpa: manchas laranja sobre a cor do material
            vec3 base = diffuseColor.rgb * (0.72 + lumTex * 0.6);
            vec3 mancha = vec3(0.9, 0.36, 0.11) * (0.5 + lumTex * 0.85);
            corFinal = mix(base, mancha, smoothstep(0.72, 0.95, tex.a));
          } else if (uAlbedoModo > 0.5) {
            corFinal = diffuseColor.rgb * tex.rgb * 1.7 * uTintura;
          } else {
            corFinal = tex.rgb * uTintura;
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, corFinal, uAlbedoForca);
          float larga = amostraTri(uDetalhe,
            vRealMundo * uEscala * 0.13, nMundo).a;
          diffuseColor.rgb *= 1.0 + (larga - 0.78) * uCorVar;
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1.06);
          if (uMolhado > 0.0) {
            diffuseColor.rgb *= 1.0 - mascaraMolhado(vRealMundo) * uMolhado * 0.34;
          }
        }`)
      // roughness map: o alfa do detalhe é o roughness absoluto da receita
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          vec3 posTex = vRealMundo * uEscala;
          posTex.y += uTempoReal * uFluxo;
          vec4 det = amostraTri(uDetalhe, posTex, normalize(vRealNormal));
          roughnessFactor = clamp(
            mix(roughnessFactor, det.a, uRoughForca), 0.04, 1.0);
          if (uMolhado > 0.0) {
            roughnessFactor = mix(roughnessFactor, 0.16,
              mascaraMolhado(vRealMundo) * uMolhado * 0.85);
          }
        }`)
      // normal mapping triplanar (aproximação em frame tangente)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec3 nMundo = normalize(vRealNormal);
          vec3 posTex = vRealMundo * uEscala;
          posTex.y += uTempoReal * uFluxo;
          vec3 nTex = amostraTri(uDetalhe, posTex, nMundo).rgb * 2.0 - 1.0;
          vec3 eixo = abs(nMundo.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 tangente = normalize(cross(eixo, nMundo));
          vec3 bitangente = cross(nMundo, tangente);
          vec3 perturbada = normalize(
            tangente * nTex.x * uNormalForca +
            bitangente * nTex.y * uNormalForca +
            nMundo * max(nTex.z, 0.22));
          normal = normalize((viewMatrix * vec4(perturbada, 0.0)).xyz);
        }`)
      // AO de contato perto do chão (SSAO só no alto)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        if (uAoChao > 0.0) {
          float ao = mix(1.0 - uAoChao * 0.55, 1.0,
                         smoothstep(0.0, 2.4, vRealMundo.y));
          reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= ao;
        }`)
      // SSS falso de folha + fresnel rim + caustics
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec3 nMundo = normalize(vRealNormal);
          vec3 vista = normalize(cameraPosition - vRealMundo);
          if (uSss > 0.0) {
            float contraLuz = pow(clamp(dot(-vista, uDirSolReal), 0.0, 1.0), 3.0);
            float wrap = clamp(dot(nMundo, uDirSolReal) * 0.5 + 0.5, 0.0, 1.0);
            totalEmissiveRadiance += diffuseColor.rgb * uCorSolReal *
              contraLuz * wrap * uSss * 0.5;
          }
          if (uRim > 0.0) {
            float fresnel = pow(1.0 - clamp(dot(nMundo, vista), 0.0, 1.0), 3.0);
            totalEmissiveRadiance += uCorSolReal * fresnel * uRim * 0.2;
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
  material.customProgramCacheKey = () => "realismo-texturas-v3";
  material.needsUpdate = true;
  return true;
}

// Vidro da estufa/galeria: sujeira/escorrido texturizado + fresnel rim
// reforçado + brilho do entardecer (alimenta bloom/glow).
export function melhorarVidro(material) {
  if (material.userData.realismo) return false;
  material.userData.realismo = true;
  const uniformsPropios = {
    uVidroTex: { value: texturaCanvas("vidro", "albedo") },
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
      .replace("#include <common>", `#include <common>
        uniform sampler2D uVidroTex;
        uniform float uTardeReal;
        uniform vec3 uDirSolReal;
        uniform vec3 uCorSolReal;
        varying vec3 vRealMundo;
        varying vec3 vRealNormal;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 nM = normalize(vRealNormal);
          vec3 w = pow(abs(nM), vec3(4.0));
          w /= max(w.x + w.y + w.z, 0.0001);
          vec3 p = vRealMundo / 3.2;
          vec4 sujeira = texture2D(uVidroTex, p.zy) * w.x
                       + texture2D(uVidroTex, p.xz) * w.y
                       + texture2D(uVidroTex, p.xy) * w.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, sujeira.rgb,
                                 sujeira.a * 0.55);
          diffuseColor.a = clamp(diffuseColor.a + sujeira.a * 0.22, 0.0, 0.92);
        }`)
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
  material.customProgramCacheKey = () => "realismo-vidro-v3";
  material.needsUpdate = true;
  return true;
}

// Respingo da fonte: gotinhas em arcos sobre a bacia (textura de gota
// radial), girando devagar no main. Some no reduced-motion via opacidade.
export function criarRespingoFonte() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, "rgba(235,250,255,1)");
  g.addColorStop(0.4, "rgba(190,230,242,0.55)");
  g.addColorStop(1, "rgba(170,220,240,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const total = 460;
  const posicoes = new Float32Array(total * 3);
  let semente = 424243;
  const rand = () => {
    semente = (semente * 1664525 + 1013904223) >>> 0;
    return semente / 4294967296;
  };
  for (let i = 0; i < total; i++) {
    const ang = rand() * Math.PI * 2;
    const raio = 0.6 + Math.pow(rand(), 0.7) * 5.6;
    const altura = 6.4 - raio * raio * 0.13 + (rand() - 0.5) * 0.9;
    posicoes[i * 3] = Math.cos(ang) * raio;
    posicoes[i * 3 + 1] = Math.max(1.1, altura);
    posicoes[i * 3 + 2] = 40 + Math.sin(ang) * raio;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
  const material = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(canvas),
    size: 0.42,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pontos = new THREE.Points(geo, material);
  pontos.name = "Realismo_RespingoFonte";
  pontos.frustumCulled = false;
  pontos.renderOrder = 3;
  return pontos;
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

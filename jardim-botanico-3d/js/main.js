import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// Cena montada no Blender (via MCP) e exportada em GLB com Draco.
// Coordenadas glTF: x = leste, y = altura, z = sul (entrada em z positivo).

const canvas = document.getElementById("cena");
const reduzMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ehCelular = Math.min(innerWidth, innerHeight) < 700;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (erro) {
  document.getElementById("carregando-status").textContent =
    "Seu navegador não conseguiu iniciar o WebGL 3D. O Jardim Botânico " +
    "de verdade fica na Rua Engenheiro Ostoja Roguski, 350, aberto todos " +
    "os dias das 6h às 19h30, com entrada gratuita.";
  throw erro;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, ehCelular ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xcfe4ef, 0.00135);

const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 1600);

// ------------------------------------------------------------------- ceu
const ceuUniforms = {
  corTopo: { value: new THREE.Color(0x4f96d8) },
  corHorizonte: { value: new THREE.Color(0xd9ecf5) },
  corSol: { value: new THREE.Color(0xfff3d0) },
  dirSol: { value: new THREE.Vector3(0.55, 0.75, 0.35).normalize() },
};
// reflexo de ambiente (gradiente ceu/horizonte/grama) para o vidro
{
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#4f96d8");
  g.addColorStop(0.48, "#d9ecf5");
  g.addColorStop(0.55, "#7cb85c");
  g.addColorStop(1, "#3f7a34");
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 256);
  const solGrad = x.createRadialGradient(360, 60, 4, 360, 60, 90);
  solGrad.addColorStop(0, "rgba(255,244,200,1)");
  solGrad.addColorStop(1, "rgba(255,244,200,0)");
  x.fillStyle = solGrad;
  x.fillRect(0, 0, 512, 256);
  const envTex = new THREE.CanvasTexture(c);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;
}

const ceu = new THREE.Mesh(
  new THREE.SphereGeometry(760, 24, 14),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: ceuUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 corTopo;
      uniform vec3 corHorizonte;
      uniform vec3 corSol;
      uniform vec3 dirSol;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 cor = mix(corHorizonte, corTopo, pow(max(h, 0.0), 0.62));
        float s = max(dot(normalize(vDir), normalize(dirSol)), 0.0);
        cor += corSol * (pow(s, 350.0) * 1.4 + pow(s, 18.0) * 0.28);
        gl_FragColor = vec4(cor, 1.0);
      }`,
  })
);
scene.add(ceu);

// ------------------------------------------------------------------- luz
const sol = new THREE.DirectionalLight(0xfff2dc, 3.1);
sol.position.set(90, 130, 55);
sol.castShadow = true;
sol.shadow.mapSize.set(ehCelular ? 1024 : 2048, ehCelular ? 1024 : 2048);
sol.shadow.camera.left = -150;
sol.shadow.camera.right = 150;
sol.shadow.camera.top = 150;
sol.shadow.camera.bottom = -150;
sol.shadow.camera.near = 20;
sol.shadow.camera.far = 420;
sol.shadow.bias = -0.0006;
sol.shadow.normalBias = 0.6;
scene.add(sol);
scene.add(sol.target);

const hemisferio = new THREE.HemisphereLight(0xcfe8ff, 0x5d7a4a, 0.95);
scene.add(hemisferio);

// luz quente dentro da estufa, acende no entardecer
const luzEstufa = new THREE.PointLight(0xffb45e, 0, 95, 1.6);
luzEstufa.position.set(0, 11, -26);
scene.add(luzEstufa);

// ------------------------------------------------------------------- agua
const aguaUniforms = {
  tempo: { value: 0 },
  corFunda: { value: new THREE.Color(0x1d6a72) },
  corRasa: { value: new THREE.Color(0x63b8bd) },
  corCeu: { value: new THREE.Color(0xbfe0ee) },
  opacidade: { value: 0.86 },
};
const materialAgua = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: aguaUniforms,
  vertexShader: `
    varying vec3 vMundo;
    void main() {
      vec4 mundo = modelMatrix * vec4(position, 1.0);
      vMundo = mundo.xyz;
      gl_Position = projectionMatrix * viewMatrix * mundo;
    }`,
  fragmentShader: `
    uniform float tempo;
    uniform vec3 corFunda;
    uniform vec3 corRasa;
    uniform vec3 corCeu;
    uniform float opacidade;
    varying vec3 vMundo;
    void main() {
      vec2 p = vMundo.xz;
      float onda = sin(p.x * 0.55 + tempo * 1.15) * 0.5
                 + sin(p.y * 0.72 - tempo * 0.9) * 0.35
                 + sin((p.x + p.y) * 0.32 + tempo * 0.55) * 0.45;
      vec3 vista = normalize(cameraPosition - vMundo);
      float fresnel = pow(1.0 - max(vista.y, 0.0), 2.2);
      vec3 cor = mix(corFunda, corRasa, 0.5 + onda * 0.28);
      cor = mix(cor, corCeu, fresnel * 0.65);
      float brilho = smoothstep(0.92, 1.0, sin(p.x * 2.4 + tempo * 2.0)
                                              * sin(p.y * 2.1 - tempo * 1.6));
      cor += brilho * 0.18;
      gl_FragColor = vec4(cor, opacidade);
    }`,
});

// ------------------------------------------------------------------- modelo
const barraCarga = document.getElementById("carregando-barra");
const statusCarga = document.getElementById("carregando-status");
const gerenciador = new THREE.LoadingManager();
gerenciador.onProgress = (_url, feito, total) => {
  barraCarga.style.width = `${Math.round((feito / total) * 100)}%`;
};
gerenciador.onError = (url) => {
  statusCarga.textContent = `Não consegui carregar ${url.split("/").pop()}. Recarregue a página.`;
};

const draco = new DRACOLoader(gerenciador);
draco.setDecoderPath("./draco/");
const loader = new GLTFLoader(gerenciador);
loader.setDRACOLoader(draco);

let materialVidroEstufa = null;
let jatosFonte = null;
let materialAguaFonte = null;
let materialLampada = null;

loader.load(
  "./models/jardim-botanico.glb",
  (gltf) => {
    const modelo = gltf.scene;
    modelo.traverse((obj) => {
      if (!obj.isMesh) return;
      const nome = obj.name || "";
      const matNome = obj.material?.name || "";
      const ehVidro = matNome === "Vidro";
      const ehAgua = nome === "Lago_Agua";
      const ehTerreno = nome.startsWith("Terreno");
      if (ehAgua) obj.material = materialAgua;
      if (ehVidro) {
        if (!materialVidroEstufa) {
          materialVidroEstufa = new THREE.MeshPhysicalMaterial({
            color: 0xbfe6ee,
            transparent: true,
            opacity: 0.32,
            roughness: 0.06,
            metalness: 0,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.5,
            side: THREE.DoubleSide,
            depthWrite: false,
            emissive: new THREE.Color(0xff9c3f),
            emissiveIntensity: 0,
          });
        }
        obj.material = materialVidroEstufa;
        obj.renderOrder = 3;
      }
      if (matNome === "Lampada") materialLampada = obj.material;
      if (nome === "Fonte_Jatos") {
        jatosFonte = obj;
        materialAguaFonte = obj.material;
      }
      obj.castShadow = !ehVidro && !ehAgua && !ehTerreno;
      obj.receiveShadow = !ehVidro && !ehAgua;
    });
    scene.add(modelo);
    document.getElementById("carregando").classList.add("pronto");
    document.querySelector(".painel-hero").classList.add("visivel");
  },
  (evento) => {
    if (evento.total > 0) {
      barraCarga.style.width =
        `${Math.round((evento.loaded / evento.total) * 100)}%`;
      statusCarga.textContent = "descomprimindo a cena (Draco)…";
    }
  },
  (erro) => {
    console.error(erro);
    statusCarga.textContent =
      "Não consegui carregar o modelo 3D. Verifique a conexão e recarregue.";
  }
);

// ------------------------------------------------------------------- polen
function criarPolen() {
  const total = ehCelular ? 260 : 520;
  const posicoes = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    posicoes[i * 3] = (Math.random() - 0.5) * 190;
    posicoes[i * 3 + 1] = 1 + Math.random() * 17;
    posicoes[i * 3 + 2] = 95 - Math.random() * 175;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfff0bd,
    size: 0.5,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pontos = new THREE.Points(geo, mat);
  pontos.frustumCulled = false;
  scene.add(pontos);
  return pontos;
}
const polen = criarPolen();


// ------------------------------------------------------------------- carpas
// Carpas que nadam de verdade sob a superficie do lago (o GLB traz as
// estaticas; estas se movem em circulos lentos com cauda balancando).
const carpas = [];
{
  const corpoGeo = new THREE.SphereGeometry(1, 10, 7);
  corpoGeo.scale(1.15, 0.32, 0.42);
  const caudaGeo = new THREE.ConeGeometry(0.42, 0.9, 6);
  caudaGeo.rotateZ(Math.PI / 2);
  caudaGeo.scale(1, 0.35, 1);
  const cores = [0xe8762b, 0xf3ead8, 0xd94f30, 0xf0a03c];
  const total = ehCelular ? 10 : 16;
  for (let i = 0; i < total; i++) {
    const grupo = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: cores[i % cores.length], roughness: 0.55,
    });
    const corpo = new THREE.Mesh(corpoGeo, mat);
    const cauda = new THREE.Mesh(caudaGeo, mat);
    cauda.position.x = -1.35;
    grupo.add(corpo, cauda);
    grupo.userData = {
      raioX: 10 + Math.random() * 20,
      raioZ: 6 + Math.random() * 13,
      fase: Math.random() * Math.PI * 2,
      velocidade: (0.05 + Math.random() * 0.05) * (i % 2 ? 1 : -1),
      cauda,
    };
    scene.add(grupo);
    carpas.push(grupo);
  }
}
function animarCarpas(tempo) {
  for (const carpa of carpas) {
    const u = carpa.userData;
    const a = u.fase + tempo * u.velocidade;
    const x = 66 + Math.cos(a) * u.raioX;
    const z = 6 + Math.sin(a) * u.raioZ;
    const dx = -Math.sin(a) * u.raioX * Math.sign(u.velocidade);
    const dz = Math.cos(a) * u.raioZ * Math.sign(u.velocidade);
    carpa.position.set(x, -0.12 + Math.sin(tempo * 0.8 + u.fase) * 0.06, z);
    carpa.rotation.y = Math.atan2(-dz, dx);
    u.cauda.rotation.y = Math.sin(tempo * 5 + u.fase * 3) * 0.45;
  }
}

// ------------------------------------------------------- qualidade adaptativa
// Se o fps cair, degrada gracioso: pixelRatio -> sombras -> polen.
const qualidade = { nivel: 0, quadros: 0, tempoAcumulado: 0 };
function vigiarFps(dt) {
  qualidade.quadros++;
  qualidade.tempoAcumulado += dt;
  if (qualidade.tempoAcumulado < 2.5) return;
  const fps = qualidade.quadros / qualidade.tempoAcumulado;
  qualidade.quadros = 0;
  qualidade.tempoAcumulado = 0;
  if (fps >= 42 || qualidade.nivel >= 3) return;
  qualidade.nivel++;
  if (qualidade.nivel === 1) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  } else if (qualidade.nivel === 2) {
    sol.castShadow = false;
  } else {
    polen.visible = false;
    renderer.setPixelRatio(1);
  }
  redimensionar();
}

// ------------------------------------------------------------------- passeio
const ETAPAS = [
  { pos: [0, 8.5, 106], alvo: [0, 10, -34] },      // entrada -> estufa
  { pos: [-21, 12, 74], alvo: [2, 3, 30] },        // jardim frances/fonte
  { pos: [17, 8.5, 24], alvo: [0, 11, -26] },      // aproximacao da estufa
  { pos: [12, 13, 60], alvo: [68, 1, 2] },         // lago
  { pos: [-4, 21, 82], alvo: [-58, 2, 4] },        // galeria/sensacoes/bosque
  { pos: [100, 90, 124], alvo: [0, 0, -2] },       // vista aerea final
].map((e) => ({
  pos: new THREE.Vector3(...e.pos),
  alvo: new THREE.Vector3(...e.alvo),
}));

const posAtual = ETAPAS[0].pos.clone();
const alvoAtual = ETAPAS[0].alvo.clone();
camera.position.copy(posAtual);
camera.lookAt(alvoAtual);

const secoes = [...document.querySelectorAll(".etapa")];
const barraProgresso = document.getElementById("progresso-barra");
const navPontos = document.getElementById("pontos");
const botoesPonto = secoes.map((secao, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", `Ir para a etapa ${i + 1} do passeio`);
  b.addEventListener("click", () =>
    secao.scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth" })
  );
  navPontos.appendChild(b);
  return b;
});

let progressoAlvo = 0;
function medirScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  progressoAlvo = max > 0 ? THREE.MathUtils.clamp(scrollY / max, 0, 1) : 0;
  barraProgresso.style.width = `${progressoAlvo * 100}%`;
  const ativa = Math.round(progressoAlvo * (ETAPAS.length - 1));
  botoesPonto.forEach((b, i) => b.classList.toggle("ativo", i === ativa));
}
addEventListener("scroll", medirScroll, { passive: true });
medirScroll();

const observador = new IntersectionObserver(
  (entradas) => {
    for (const entrada of entradas) {
      if (entrada.isIntersecting) {
        entrada.target.querySelector(".painel")?.classList.add("visivel");
      }
    }
  },
  { threshold: 0.32 }
);
secoes.forEach((s) => observador.observe(s));

function cameraDoPasseio(progresso) {
  const trecho = progresso * (ETAPAS.length - 1);
  const i = Math.min(Math.floor(trecho), ETAPAS.length - 2);
  const t = trecho - i;
  const suave = t * t * (3 - 2 * t);
  return {
    pos: ETAPAS[i].pos.clone().lerp(ETAPAS[i + 1].pos, suave),
    alvo: ETAPAS[i].alvo.clone().lerp(ETAPAS[i + 1].alvo, suave),
  };
}

// ------------------------------------------------------------------- livre
const controles = new OrbitControls(camera, canvas);
controles.enableDamping = true;
controles.dampingFactor = 0.06;
controles.maxPolarAngle = Math.PI * 0.495;
controles.minDistance = 7;
controles.maxDistance = 280;
controles.enabled = false;

const btnExplorar = document.getElementById("btn-explorar");
const modoLivre = document.getElementById("modo-livre");
let livre = false;

function definirLivre(ativo) {
  livre = ativo;
  document.body.classList.toggle("livre", ativo);
  modoLivre.hidden = !ativo;
  btnExplorar.setAttribute("aria-pressed", String(ativo));
  btnExplorar.textContent = ativo ? "Voltar ao passeio" : "Explorar livre";
  controles.enabled = ativo;
  if (ativo) {
    controles.target.copy(alvoAtual);
    controles.update();
  }
}
btnExplorar.addEventListener("click", () => definirLivre(!livre));
document.getElementById("btn-passeio").addEventListener("click", () =>
  definirLivre(false)
);
document.getElementById("btn-voltar").addEventListener("click", () =>
  scrollTo({ top: 0, behavior: reduzMovimento ? "auto" : "smooth" })
);

// --------------------------------------------------------------- entardecer
const DIA = {
  solCor: new THREE.Color(0xfff2dc), solForca: 3.1,
  solPos: new THREE.Vector3(90, 130, 55),
  hemiCeu: new THREE.Color(0xcfe8ff), hemiChao: new THREE.Color(0x5d7a4a),
  hemiForca: 0.95,
  topo: new THREE.Color(0x4f96d8), horizonte: new THREE.Color(0xd9ecf5),
  corSolCeu: new THREE.Color(0xfff3d0),
  neblina: new THREE.Color(0xcfe4ef), neblinaDens: 0.00135,
  aguaCeu: new THREE.Color(0xbfe0ee), exposicao: 1.06,
};
const TARDE = {
  solCor: new THREE.Color(0xff9a4d), solForca: 2.0,
  solPos: new THREE.Vector3(-120, 26, 38),
  hemiCeu: new THREE.Color(0x7d86b8), hemiChao: new THREE.Color(0x3d4a38),
  hemiForca: 0.55,
  topo: new THREE.Color(0x35477e), horizonte: new THREE.Color(0xf2a65e),
  corSolCeu: new THREE.Color(0xffb066),
  neblina: new THREE.Color(0xd99a72), neblinaDens: 0.0017,
  aguaCeu: new THREE.Color(0xf0b183), exposicao: 1.0,
};
let tardeAlvo = 0;
let tardeAtual = 0;

function aplicarHora(t) {
  sol.color.copy(DIA.solCor).lerp(TARDE.solCor, t);
  sol.intensity = THREE.MathUtils.lerp(DIA.solForca, TARDE.solForca, t);
  sol.position.copy(DIA.solPos).lerp(TARDE.solPos, t);
  hemisferio.color.copy(DIA.hemiCeu).lerp(TARDE.hemiCeu, t);
  hemisferio.groundColor.copy(DIA.hemiChao).lerp(TARDE.hemiChao, t);
  hemisferio.intensity = THREE.MathUtils.lerp(DIA.hemiForca, TARDE.hemiForca, t);
  ceuUniforms.corTopo.value.copy(DIA.topo).lerp(TARDE.topo, t);
  ceuUniforms.corHorizonte.value.copy(DIA.horizonte).lerp(TARDE.horizonte, t);
  ceuUniforms.corSol.value.copy(DIA.corSolCeu).lerp(TARDE.corSolCeu, t);
  ceuUniforms.dirSol.value.copy(sol.position).normalize();
  scene.fog.color.copy(DIA.neblina).lerp(TARDE.neblina, t);
  scene.fog.density = THREE.MathUtils.lerp(DIA.neblinaDens, TARDE.neblinaDens, t);
  aguaUniforms.corCeu.value.copy(DIA.aguaCeu).lerp(TARDE.aguaCeu, t);
  renderer.toneMappingExposure =
    THREE.MathUtils.lerp(DIA.exposicao, TARDE.exposicao, t);
  luzEstufa.intensity = t * 2600;
  scene.environmentIntensity = THREE.MathUtils.lerp(0.5, 0.22, t);
  if (materialVidroEstufa) materialVidroEstufa.emissiveIntensity = t * 0.55;
  if (materialLampada) materialLampada.emissiveIntensity = 0.35 + t * 2.4;
}
aplicarHora(0);

const btnHora = document.getElementById("btn-hora");
btnHora.addEventListener("click", () => {
  tardeAlvo = tardeAlvo > 0.5 ? 0 : 1;
  document.body.classList.toggle("entardecer", tardeAlvo > 0.5);
  btnHora.setAttribute("aria-pressed", String(tardeAlvo > 0.5));
  document.getElementById("btn-hora-texto").textContent =
    tardeAlvo > 0.5 ? "Dia" : "Entardecer";
  if (reduzMovimento) {
    tardeAtual = tardeAlvo;
    aplicarHora(tardeAtual);
  }
});

// ------------------------------------------------------------------- loop
function redimensionar() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", redimensionar);
redimensionar();

const relogio = new THREE.Clock();
let progressoSuave = 0;

function animar() {
  requestAnimationFrame(animar);
  const dt = Math.min(relogio.getDelta(), 0.05);
  const tempo = relogio.elapsedTime;

  if (!reduzMovimento) {
    aguaUniforms.tempo.value = tempo;
    animarCarpas(tempo);
    if (jatosFonte) {
      // so a altura pulsa: escalar x/z deslocaria a fonte da praca
      jatosFonte.scale.set(1, 1 + Math.sin(tempo * 3.4) * 0.05, 1);
    }
    if (materialAguaFonte) {
      materialAguaFonte.opacity = 0.68 + Math.sin(tempo * 2.2) * 0.1;
    }
  }
  vigiarFps(dt);

  if (tardeAtual !== tardeAlvo) {
    const passo = dt * 0.55;
    tardeAtual = THREE.MathUtils.clamp(
      tardeAtual + Math.sign(tardeAlvo - tardeAtual) * passo, 0, 1
    );
    aplicarHora(tardeAtual);
  }

  if (livre) {
    controles.update();
    posAtual.copy(camera.position);
    alvoAtual.copy(controles.target);
  } else {
    if (reduzMovimento) {
      progressoSuave = progressoAlvo;
    } else {
      progressoSuave +=
        (progressoAlvo - progressoSuave) * (1 - Math.exp(-dt * 3.2));
    }
    const destino = cameraDoPasseio(progressoSuave);
    if (!reduzMovimento) {
      destino.pos.x += Math.sin(tempo * 0.16) * 0.7;
      destino.pos.y += Math.sin(tempo * 0.21) * 0.35;
    }
    posAtual.copy(destino.pos);
    alvoAtual.copy(destino.alvo);
    camera.position.copy(posAtual);
    camera.lookAt(alvoAtual);
  }

  if (!reduzMovimento) {
    polen.rotation.y = tempo * 0.004;
    polen.position.y = Math.sin(tempo * 0.24) * 0.7;
    polen.position.x = Math.sin(tempo * 0.07) * 2.4;
  }

  renderer.render(scene, camera);
}
animar();

addEventListener("keydown", (evento) => {
  if (evento.target.matches("input, textarea, select")) return;
  const atual = Math.round(progressoAlvo * (ETAPAS.length - 1));
  if (["ArrowDown", "ArrowRight", "PageDown"].includes(evento.key)) {
    evento.preventDefault();
    secoes[Math.min(atual + 1, secoes.length - 1)]
      .scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth" });
  } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(evento.key)) {
    evento.preventDefault();
    secoes[Math.max(atual - 1, 0)]
      .scrollIntoView({ behavior: reduzMovimento ? "auto" : "smooth" });
  } else if (evento.key.toLowerCase() === "l") {
    definirLivre(!livre);
  } else if (evento.key.toLowerCase() === "t") {
    btnHora.click();
  }
});

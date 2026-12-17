// tijera/escena.js
// Los dos adornos 3D de la portada, modelados por codigo (no hay archivo 3D
// que descargar), cada uno en su propio lugar:
//   * La tijera de barbero: dos hojas de acero pulido, los anillos con goma
//     roja y azul, el apoyadedo y el tornillo del medio. Cada tanto da dos
//     tijeretazos, y tambien al tocarla.
//   * El poste de barberia: el cilindro con las franjas en espiral que giran,
//     el vidrio y las tapas cromadas. Al tocarlo gira mas rapido un rato.
//
// Los dos flotan despacio y solo se dibujan mientras estan a la vista, para no
// gastar bateria.
//
// Este archivo trae la libreria three.js: se descarga aparte y despues que la
// pagina (ver Tijera.jsx), asi reservar un turno no espera por un adorno.

import {
  ACESFilmicToneMapping, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  Mesh, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, RepeatWrapping, Scene, Shape, SphereGeometry,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const ROJO = 0xd4202f
const AZUL = 0x2a5bd7

// Cuanto se abre cada mitad, en radianes.
const ABIERTA = 0.27
const CERRADA = 0.035
// Duracion de cada tijeretazo y cada cuanto los da sola, en segundos.
const TIJERETAZO = 0.42
const CADA = 6

// Cuantas vueltas por segundo parece dar el poste.
const GIRO_POSTE = 0.18

const suavizar = (x) => x * x * (3 - 2 * x)

// Las franjas del poste: rojo, blanco, azul, blanco, en diagonal. Se dibujan
// en un cuadrado que se repite sin cortes; enrollado en el cilindro queda la
// espiral.
function franjas() {
  const lado = 256
  const lienzo = document.createElement('canvas')
  lienzo.width = lado
  lienzo.height = lado
  const dibujo = lienzo.getContext('2d')
  const colores = ['#d4202f', '#f4f0e8', '#2a5bd7', '#f4f0e8']
  // Cada franja es un paralelogramo en diagonal; se dibujan de mas para cubrir las esquinas.
  for (let i = -4; i < 8; i += 1) {
    dibujo.fillStyle = colores[((i % 4) + 4) % 4]
    const desde = (i * lado) / 4
    dibujo.beginPath()
    dibujo.moveTo(desde, 0)
    dibujo.lineTo(desde + lado / 4, 0)
    dibujo.lineTo(desde + lado / 4 - lado, lado)
    dibujo.lineTo(desde - lado, lado)
    dibujo.closePath()
    dibujo.fill()
  }
  const textura = new CanvasTexture(lienzo)
  textura.colorSpace = SRGBColorSpace
  textura.wrapS = RepeatWrapping
  textura.wrapT = RepeatWrapping
  textura.repeat.set(1, 1.6)
  textura.anisotropy = 4
  return textura
}

// El poste de barberia, parado. Devuelve { grupo, textura, materiales }.
function poste(acero) {
  const grupo = new Group()
  const textura = franjas()
  const rayas = new MeshStandardMaterial({ map: textura, roughness: 0.38 })
  // El vidrio: casi transparente, solo se le ven los brillos.
  const vidrio = new MeshStandardMaterial({
    color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1, depthWrite: false,
  })

  const alto = 4.3
  grupo.add(new Mesh(new CylinderGeometry(0.36, 0.36, alto, 48, 1, true), rayas))
  grupo.add(new Mesh(new CylinderGeometry(0.43, 0.43, alto, 48, 1, true), vidrio))

  // Las tapas de arriba y de abajo, con un aro y una bolita en la punta.
  for (const lado of [1, -1]) {
    const tapa = new Mesh(new CylinderGeometry(0.52, 0.5, 0.26, 48), acero)
    tapa.position.y = lado * (alto / 2 + 0.13)
    const aro = new Mesh(new TorusGeometry(0.47, 0.045, 14, 48), acero)
    aro.rotation.x = Math.PI / 2
    aro.position.y = lado * (alto / 2 + 0.01)
    const cuello = new Mesh(new CylinderGeometry(lado > 0 ? 0.16 : 0.3, 0.3, 0.22, 32), acero)
    cuello.position.y = lado * (alto / 2 + 0.37)
    grupo.add(tapa, aro, cuello)
  }
  const bolita = new Mesh(new SphereGeometry(0.24, 32, 20), acero)
  bolita.position.y = alto / 2 + 0.66
  grupo.add(bolita)

  return { grupo, textura, materiales: [rayas, vidrio] }
}

// Media tijera. "lado" (1 o -1) la espeja: las dos mitades son iguales.
function mitad(lado, acero, goma) {
  const x = (valor) => valor * lado
  const grupo = new Group()

  // Contorno: la punta arriba, el filo casi recto del lado de adentro, y el
  // mango que cruza por el tornillo (0, 0) hacia el otro lado.
  const contorno = new Shape()
  contorno.moveTo(x(-0.1), 0.12)
  contorno.bezierCurveTo(x(-0.09), 1.2, x(-0.04), 2.3, x(0.015), 3.3)
  contorno.bezierCurveTo(x(0.17), 2.7, x(0.3), 1.4, x(0.31), 0.3)
  contorno.bezierCurveTo(x(0.31), -0.35, x(-0.14), -0.85, x(-0.31), -1.72)
  contorno.lineTo(x(-0.55), -1.68)
  contorno.bezierCurveTo(x(-0.47), -0.95, x(-0.15), -0.5, x(-0.1), 0.12)

  const solido = new ExtrudeGeometry(contorno, {
    depth: 0.07, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.045, bevelSegments: 4, curveSegments: 28,
  })
  // La hoja se afina hacia la punta y hacia el filo, como una de verdad. Esa
  // inclinacion es la que hace correr los brillos por el acero cuando se mueve.
  const puntos = solido.attributes.position
  for (let i = 0; i < puntos.count; i += 1) {
    const alto = Math.min(1, Math.max(0, puntos.getY(i)) / 3.3)
    const esFilo = puntos.getY(i) > 0.35 && puntos.getX(i) * lado < 0.06
    puntos.setZ(i, (puntos.getZ(i) - 0.035) * (1 - 0.5 * alto) * (esFilo ? 0.25 : 1.25))
  }
  grupo.add(new Mesh(toCreasedNormals(solido, 0.5), acero))

  // El anillo, apenas ovalado, y la goma de color por dentro.
  const anillo = new Group()
  anillo.position.set(x(-0.62), -2.22, 0)
  anillo.rotation.z = x(0.2)
  anillo.scale.set(0.92, 1.12, 1)
  anillo.add(new Mesh(new TorusGeometry(0.5, 0.105, 24, 72), acero))
  anillo.add(new Mesh(new TorusGeometry(0.405, 0.07, 20, 64), goma))
  grupo.add(anillo)

  return grupo
}

// La tijera sola. Devuelve { toque, destruir }, o tira un error si el celular no puede con 3D.
export function crearTijera(lienzo, opciones = {}) {
  return montar(lienzo, { ...opciones, distancia: 13.6 }, ({ acero, materiales, quieta }) => {
    const gomaRoja = new MeshStandardMaterial({ color: ROJO, roughness: 0.42 })
    const gomaAzul = new MeshStandardMaterial({ color: AZUL, roughness: 0.42 })
    materiales.push(gomaRoja, gomaAzul)

    const tijera = new Group()
    const delante = mitad(1, acero, gomaRoja)
    const atras = mitad(-1, acero, gomaAzul)
    delante.position.z = 0.085
    atras.position.z = -0.085
    tijera.add(delante, atras)

    // El apoyadedo: la colita curva que sale de uno de los anillos.
    const apoyo = new CatmullRomCurve3([
      new Vector3(-0.78, -2.72, 0), new Vector3(-0.92, -2.98, 0.01), new Vector3(-1.14, -3.14, 0.03), new Vector3(-1.4, -3.12, 0.05),
    ])
    delante.add(new Mesh(new TubeGeometry(apoyo, 28, 0.07, 14), acero))
    const puntera = new Mesh(new TorusGeometry(0.035, 0.05, 14, 24), acero)
    puntera.position.set(-1.41, -3.12, 0.05)
    puntera.rotation.y = Math.PI / 2
    delante.add(puntera)

    // El tornillo, con su ranura.
    const tornillo = new Mesh(new CylinderGeometry(0.15, 0.17, 0.1, 40), acero)
    tornillo.rotation.x = Math.PI / 2
    tornillo.position.set(0.06, 0.02, 0.2)
    const tapa = new Mesh(new CylinderGeometry(0.085, 0.085, 0.03, 32), gomaRoja)
    tapa.rotation.x = Math.PI / 2
    tapa.position.set(0.06, 0.02, 0.262)
    tijera.add(tornillo, tapa)

    const soporte = new Group()
    tijera.position.y = -0.08
    soporte.add(tijera)
    // Inclinada, con la punta hacia arriba a la derecha.
    soporte.rotation.z = -0.62

    let corte = quieta ? Infinity : -0.9 // arranca dando un tijeretazo al aparecer
    return {
      objeto: soporte,
      animar(tiempo, paso, mira) {
        corte += paso
        if (corte > CADA) corte = 0
        // Dos tijeretazos seguidos y despues queda abierta hasta la proxima vez.
        const fase = corte / TIJERETAZO
        const cierre = fase >= 0 && fase < 2 ? suavizar(1 - Math.abs((fase % 1) * 2 - 1)) : 0
        const angulo = ABIERTA + (CERRADA - ABIERTA) * cierre
        // Cada mitad gira por el tornillo; la hoja y su anillo quedan en lados opuestos.
        delante.rotation.z = -angulo
        atras.rotation.z = angulo

        soporte.rotation.y = -0.32 + Math.sin(tiempo * 0.55) * 0.42 + mira.x * 0.35
        soporte.rotation.x = 0.1 + Math.sin(tiempo * 0.4) * 0.1 + mira.y * 0.25
        soporte.position.y = Math.sin(tiempo * 0.9) * 0.1
      },
      toque() {
        if (!quieta && corte > TIJERETAZO * 2) corte = 0
      },
    }
  })
}

// El poste de barberia solo. Devuelve { toque, destruir }, o tira un error si no hay 3D.
export function crearPoste(lienzo, opciones = {}) {
  return montar(lienzo, { ...opciones, distancia: 12 }, ({ acero, materiales, texturas }) => {
    const barberia = poste(acero)
    materiales.push(...barberia.materiales)
    texturas.push(barberia.textura)
    const grupo = new Group()
    grupo.add(barberia.grupo)
    // Un poco mas abajo, para que la bolita de arriba no quede pegada al borde.
    barberia.grupo.position.y = -0.2

    let impulso = 0
    return {
      objeto: grupo,
      animar(tiempo, paso, mira) {
        // Las franjas suben, como en un poste de verdad que gira. Al tocarlo gira mas rapido un rato.
        impulso = Math.max(0, impulso - paso * 1.5)
        barberia.textura.offset.y -= paso * GIRO_POSTE * 1.6 * (1 + impulso * 4)
        grupo.rotation.y = Math.sin(tiempo * 0.5) * 0.35 + mira.x * 0.3
        grupo.rotation.z = Math.sin(tiempo * 0.37) * 0.04
        grupo.rotation.x = 0.06 + mira.y * 0.15
        grupo.position.y = Math.sin(tiempo * 0.9 + 1.4) * 0.08
      },
      toque() {
        impulso = 1
      },
    }
  })
}

// Lo comun a los dos adornos: el dibujante, la luz, los reflejos, seguir al
// mouse y dibujar solo mientras esta a la vista. "armar" arma el modelo y
// devuelve { objeto, animar(tiempo, paso, mira), toque }.
function montar(lienzo, { quieta = false, alDibujar, distancia }, armar) {
  const dibujante = new WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true, powerPreference: 'low-power' })
  dibujante.toneMapping = ACESFilmicToneMapping
  dibujante.toneMappingExposure = 1

  const escena = new Scene()
  const camara = new PerspectiveCamera(28, 1, 0.1, 50)
  camara.position.z = distancia

  // Los reflejos del acero salen de una habitacion iluminada, tambien hecha por codigo.
  const generador = new PMREMGenerator(dibujante)
  const habitacion = new RoomEnvironment()
  const reflejos = generador.fromScene(habitacion, 0.03)
  escena.environment = reflejos.texture
  escena.environmentIntensity = 0.8
  habitacion.dispose()
  generador.dispose()

  const luz = new DirectionalLight(0xffffff, 1.5)
  luz.position.set(3, 5, 6)
  const brilloRojo = new DirectionalLight(0xff5a66, 0.35)
  brilloRojo.position.set(-6, -1, 2)
  const brilloAzul = new DirectionalLight(0x6b93f0, 0.8)
  brilloAzul.position.set(6, -3, -1)
  escena.add(luz, brilloRojo, brilloAzul)

  const acero = new MeshStandardMaterial({ color: 0xd3d5da, metalness: 1, roughness: 0.16 })
  const materiales = [acero]
  const texturas = []
  const modelo = armar({ acero, materiales, texturas, quieta })
  escena.add(modelo.objeto)

  let pedido = 0
  let aLaVista = true
  let anterior = 0
  let tiempo = 0
  let primera = true
  const mira = { x: 0, y: 0 }
  const miraActual = { x: 0, y: 0 }

  function acomodar() {
    const { clientWidth: ancho, clientHeight: alto } = lienzo
    if (!ancho || !alto) return
    dibujante.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    dibujante.setSize(ancho, alto, false)
    camara.aspect = ancho / alto
    // En un lienzo angosto (el poste) se aleja la camara para que entre a lo ancho.
    camara.position.z = distancia * Math.max(1, 0.3 / camara.aspect)
    camara.updateProjectionMatrix()
  }

  function dibujar(paso = 0) {
    modelo.animar(tiempo, paso, miraActual)
    dibujante.render(escena, camara)
    if (primera) {
      primera = false
      alDibujar?.()
    }
  }

  function cuadro(ahora) {
    const paso = Math.min((ahora - (anterior || ahora)) / 1000, 0.05)
    anterior = ahora
    tiempo += paso
    miraActual.x += (mira.x - miraActual.x) * 0.06
    miraActual.y += (mira.y - miraActual.y) * 0.06
    dibujar(paso)
    pedido = requestAnimationFrame(cuadro)
  }

  function seguir() {
    cancelAnimationFrame(pedido)
    anterior = 0
    if (!quieta && aLaVista && !document.hidden) pedido = requestAnimationFrame(cuadro)
  }

  // Sigue apenas al mouse (en el celular no hay mouse: solo flota).
  function alMover(evento) {
    if (evento.pointerType !== 'mouse') return
    mira.x = (evento.clientX / window.innerWidth) * 2 - 1
    mira.y = (evento.clientY / window.innerHeight) * 2 - 1
  }

  const tamanio = new ResizeObserver(() => {
    acomodar()
    dibujar()
  })
  const vista = new IntersectionObserver(([entrada]) => {
    aLaVista = entrada.isIntersecting
    seguir()
  })
  tamanio.observe(lienzo)
  vista.observe(lienzo)
  document.addEventListener('visibilitychange', seguir)
  if (!quieta) window.addEventListener('pointermove', alMover, { passive: true })

  acomodar()
  dibujar()
  seguir()

  return {
    toque: () => modelo.toque(),
    destruir() {
      cancelAnimationFrame(pedido)
      tamanio.disconnect()
      vista.disconnect()
      document.removeEventListener('visibilitychange', seguir)
      window.removeEventListener('pointermove', alMover)
      escena.traverse((objeto) => objeto.geometry?.dispose())
      for (const material of materiales) material.dispose()
      for (const textura of texturas) textura.dispose()
      reflejos.dispose()
      dibujante.dispose()
    },
  }
}

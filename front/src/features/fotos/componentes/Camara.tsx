import { useEffect, useRef, useState } from 'react'
import { Check, ImagePlus, Loader2, Maximize2, Minimize2, SwitchCamera } from 'lucide-react'
import type { Angulo } from '@/features/fotos/tipos'
import { ANGULOS } from '@/features/fotos/tipos'
import { capturarVideo, comprimirArchivo } from '@/features/fotos/imagen'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Visor de cámara (guía: componente "Visor de cámara").
 * Usa la cámara trasera de la tablet con getUserMedia. El navegador solo la permite en HTTPS
 * o en localhost; si no está disponible, se ofrece elegir la foto (en la tablet abre la app de cámara).
 */
export function Camara({
  angulo,
  folio,
  tomadas,
  miniaturas = {},
  paciente,
  onCambiarAngulo,
  onCaptura,
}: {
  angulo: Angulo
  folio: string
  tomadas: Angulo[]
  /** URL de la foto ya tomada de cada ángulo (miniaturas en pantalla completa). */
  miniaturas?: Partial<Record<Angulo, string>>
  /** Paciente, para el encabezado de la pantalla completa. */
  paciente?: string
  onCambiarAngulo: (a: Angulo) => void
  onCaptura: (foto: Blob) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const archivoRef = useRef<HTMLInputElement>(null)
  const [estado, setEstado] = useState<'iniciando' | 'lista' | 'sin-camara'>('iniciando')
  const [procesando, setProcesando] = useState(false)
  // Cámara frontal (o webcam de laptop): la vista previa va en espejo, como en la app de cámara.
  // La foto se guarda sin invertir para que el lado derecho del paciente siga siendo el derecho.
  const [espejo, setEspejo] = useState(false)
  // Trasera (la de la tablet) o delantera. El botón para cambiar solo aparece si hay más de una cámara.
  const [lado, setLado] = useState<'environment' | 'user'>('environment')
  const [variasCamaras, setVariasCamaras] = useState(false)
  const actual = ANGULOS.findIndex((a) => a.valor === angulo)
  // Pantalla completa: solo la cámara, como en la app de cámara (sin menú, encabezado ni panel lateral).
  const [completa, setCompleta] = useState(false)

  useEffect(() => {
    if (!completa) return
    const salirConEsc = (e: KeyboardEvent) => e.key === 'Escape' && setCompleta(false)
    // Si el navegador sale de su pantalla completa (gesto o botón del sistema), también se sale aquí.
    const alSalirDelNavegador = () => !document.fullscreenElement && setCompleta(false)
    const desbordamiento = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', salirConEsc)
    document.addEventListener('fullscreenchange', alSalirDelNavegador)
    // También oculta la barra del navegador cuando se puede (en la tablet); si no, basta con cubrir la página.
    document.documentElement.requestFullscreen?.().catch(() => {})
    return () => {
      document.body.style.overflow = desbordamiento
      document.removeEventListener('keydown', salirConEsc)
      document.removeEventListener('fullscreenchange', alSalirDelNavegador)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [completa])
  const listas = tomadas.length === ANGULOS.length

  useEffect(() => {
    let vivo = true
    let stream: MediaStream | null = null
    if (!navigator.mediaDevices?.getUserMedia) {
      setEstado('sin-camara')
      return
    }
    setEstado('iniciando')
    const pedir = (facingMode: ConstrainDOMString) =>
      navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      })
    // Primero la cámara pedida exactamente; si no existe (p. ej. una laptop sin cámara trasera), la que haya.
    pedir({ exact: lado })
      .catch(() => pedir({ ideal: lado }))
      .then(async (s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (videoRef.current) videoRef.current.srcObject = s
        // Las webcams de laptop no informan facingMode: también son delanteras.
        setEspejo(s.getVideoTracks()[0]?.getSettings().facingMode !== 'environment')
        setEstado('lista')
        // Con el permiso ya dado, el navegador lista todas las cámaras.
        const dispositivos = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        if (vivo) setVariasCamaras(dispositivos.filter((d) => d.kind === 'videoinput').length > 1)
      })
      .catch(() => vivo && setEstado('sin-camara'))
    return () => {
      vivo = false
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [lado])

  async function procesar(obtener: () => Promise<Blob>) {
    setProcesando(true)
    try {
      onCaptura(await obtener())
    } finally {
      setProcesando(false)
    }
  }

  function tomar() {
    const video = videoRef.current
    if (estado === 'lista' && video && video.videoWidth > 0) void procesar(() => capturarVideo(video))
    else archivoRef.current?.click()
  }

  const disparador = (
    <button
      type="button"
      onClick={tomar}
      disabled={procesando || estado === 'iniciando'}
      aria-label={`Tomar foto: ${ANGULOS[actual].label}`}
      className={cn(
        'shrink-0 rounded-full border-4 border-gris-300 bg-blanco transition-transform active:scale-95 disabled:opacity-50',
        completa ? 'size-20 ring-4 ring-blanco/30' : 'size-14',
      )}
    />
  )
  const cambiarCamara = variasCamaras && (
    <Button
      variant="icon"
      size="icon"
      onClick={() => setLado((l) => (l === 'environment' ? 'user' : 'environment'))}
      disabled={estado === 'iniciando' || procesando}
      aria-label={lado === 'environment' ? 'Usar la cámara delantera' : 'Usar la cámara trasera'}
      title={lado === 'environment' ? 'Usar la cámara delantera' : 'Usar la cámara trasera'}
      className={cn(completa && 'border-blanco/40 bg-blanco/10 text-blanco hover:bg-blanco/20')}
    >
      <SwitchCamera aria-hidden />
    </Button>
  )
  const elegirArchivo = estado === 'lista' && (
    <Button
      variant="icon"
      size="icon"
      onClick={() => archivoRef.current?.click()}
      aria-label="Elegir foto desde archivo"
      className={cn(completa && 'border-blanco/40 bg-blanco/10 text-blanco hover:bg-blanco/20')}
    >
      <ImagePlus aria-hidden />
    </Button>
  )

  return (
    <section
      aria-label="Cámara"
      className={cn(
        'bg-gris-900 text-blanco',
        completa ? 'fixed inset-0 z-50 flex flex-col' : 'overflow-hidden rounded-lg',
      )}
    >
      <header className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <p className="shrink-0 whitespace-nowrap font-semibold">
          {ANGULOS[actual].label} · {actual + 1} de 3
        </p>
        <div className="flex min-w-0 items-center gap-3">
          {/* En teléfono no cabe: el folio ya está en el encabezado de la página. */}
          <p className={cn('truncate font-mono text-gris-300', !completa && 'max-sm:hidden')}>
            {completa && paciente ? `${paciente} · ` : ''}
            {folio}
          </p>
          {completa && listas ? (
            <Button size="sm" onClick={() => setCompleta(false)}>
              <Check aria-hidden /> Listo, 3 de 3
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCompleta((c) => !c)}
              aria-label={completa ? 'Salir de pantalla completa' : 'Pantalla completa'}
              className="text-blanco hover:bg-blanco/10"
            >
              {completa ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
              <span className={completa ? undefined : 'max-sm:hidden'}>{completa ? 'Salir' : 'Pantalla completa'}</span>
            </Button>
          )}
        </div>
      </header>

      {/* En pantalla completa el visor 4:3 ocupa todo el espacio que cabe, sin recortar lo que se captura. */}
      <div className={cn(completa && 'flex min-h-0 flex-1 items-center justify-center bg-black [container-type:size]')}>
        <div
          className={cn(
            'relative aspect-[4/3] bg-gris-700',
            completa && 'w-[min(100cqw,calc(100cqh*4/3))]',
          )}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn('absolute inset-0 size-full object-cover', espejo && '-scale-x-100', estado !== 'lista' && 'hidden')}
          />
          {/* Guía de encuadre: mismo lugar en cada sesión para que las fotos sean comparables */}
          <svg viewBox="0 0 400 300" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
            <ellipse cx="200" cy="140" rx="62" ry="92" fill="none" stroke="white" strokeWidth="2" strokeDasharray="7 6" />
          </svg>
          <p className={cn('absolute inset-x-0 bottom-4 px-4 text-center drop-shadow', completa ? 'text-base' : 'text-sm')}>
            {estado === 'sin-camara'
              ? 'Cámara no disponible aquí. Toca el botón para tomar o elegir la foto.'
              : indicacion(ANGULOS[actual].indicacion, espejo)}
          </p>
          {estado === 'iniciando' && (
            <Loader2 className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 animate-spin" aria-label="Abriendo cámara" />
          )}
        </div>
      </div>

      <footer
        className={cn(
          'flex items-center gap-3 px-4',
          completa ? 'grid grid-cols-[1fr_auto_1fr] py-4' : 'justify-between py-3',
        )}
      >
        <div role="radiogroup" aria-label="Ángulo" className="flex flex-wrap gap-2">
          {ANGULOS.map((a) => {
            const miniatura = completa ? miniaturas[a.valor] : undefined
            return (
              <button
                key={a.valor}
                type="button"
                role="radio"
                aria-checked={a.valor === angulo}
                onClick={() => onCambiarAngulo(a.valor)}
                className={cn(
                  'flex h-11 items-center gap-2 rounded-full border text-sm transition-colors',
                  miniatura ? 'pl-1 pr-4' : 'px-4',
                  a.valor === angulo
                    ? 'border-azul-300 bg-azul-50 text-azul-700'
                    : 'border-gris-500 bg-blanco text-gris-900 hover:bg-gris-100',
                )}
              >
                {miniatura && <img src={miniatura} alt="" className="size-9 rounded-full object-cover" />}
                {tomadas.includes(a.valor) && !miniatura ? '✓ ' : ''}
                {a.corto}
              </button>
            )
          })}
        </div>
        {completa ? (
          <>
            {disparador}
            <div className="flex justify-end gap-2">
              {cambiarCamara}
              {elegirArchivo}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            {cambiarCamara}
            {elegirArchivo}
            {disparador}
          </div>
        )}
        <input
          ref={archivoRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const archivo = e.target.files?.[0]
            e.target.value = ''
            if (archivo) void procesar(() => comprimirArchivo(archivo))
          }}
        />
      </footer>
    </section>
  )
}

/**
 * La flecha de la indicación apunta hacia donde se ve girar al paciente en la vista previa: con la
 * cámara delantera la vista va en espejo y la flecha se invierte. El texto ("a su izquierda") no
 * cambia porque habla del lado del paciente, y la foto siempre se guarda sin invertir.
 */
function indicacion(texto: string, espejo: boolean): string {
  if (!espejo) return texto
  if (texto.endsWith(' →')) return `← ${texto.slice(0, -2)}`
  if (texto.startsWith('← ')) return `${texto.slice(2)} →`
  return texto
}

import { useEffect, useState } from 'react'
import { Camera, ImageOff } from 'lucide-react'
import { fotosApi } from '@/features/fotos/api'
import type { Fotografia } from '@/features/fotos/tipos'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

/**
 * Imagen de una foto clínica. No se usa <img src={archivo_url}> directo porque el archivo
 * requiere el token de sesión: se descarga como Blob y se muestra con una URL local.
 * Si el archivo no existe (404), se muestra "Foto no disponible" en lugar de un recuadro vacío.
 */
export function FotoImagen({ foto, alt, className }: { foto: Fotografia; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [fallo, setFallo] = useState<'no-existe' | 'error' | null>(null)

  useEffect(() => {
    let vivo = true
    let creada: string | null = null
    setUrl(null)
    setFallo(null)
    fotosApi
      .imagen(foto)
      .then((blob) => {
        if (!vivo) return
        creada = URL.createObjectURL(blob)
        setUrl(creada)
      })
      .catch((e) => vivo && setFallo(e instanceof ApiError && e.status === 404 ? 'no-existe' : 'error'))
    return () => {
      vivo = false
      if (creada) URL.revokeObjectURL(creada)
    }
  }, [foto])

  if (url) return <img src={url} alt={alt} className={cn('size-full object-cover', className)} />
  const texto = fallo === 'no-existe' ? 'Foto no disponible' : 'No se pudo cargar'
  return (
    <div
      role="img"
      aria-label={fallo ? `${alt ? `${alt}: ` : ''}${texto}` : `${alt ? `${alt}: ` : ''}cargando`}
      className={cn(
        '@container flex size-full flex-col items-center justify-center gap-1 p-1 text-center',
        fallo ? 'bg-gris-50' : 'bg-rosa-50',
        className,
      )}
    >
      {fallo ? (
        <>
          <ImageOff className="size-6 shrink-0 text-gris-300" aria-hidden />
          {/* El texto solo cabe en miniaturas medianas o grandes; en las chiquitas basta el icono. */}
          <span className="hidden text-xs text-gris-500 @[80px]:block" aria-hidden>
            {texto}
          </span>
        </>
      ) : (
        <Camera className="size-6 animate-pulse text-rosa-300" aria-hidden />
      )}
    </div>
  )
}

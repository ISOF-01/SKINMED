import type { EstadoAutorizacion } from '@/features/fotos/tipos'
import { Badge } from '@/components/ui/badge'
import { formatFecha } from '@/lib/utils'

/** Etiqueta del estado de la autorización de fotos (galería y captura). */
export function BadgeAutorizacion({ autorizacion }: { autorizacion: EstadoAutorizacion }) {
  switch (autorizacion.estado) {
    case 'autorizada':
      return <Badge variant="exito">Firmada</Badge>
    case 'rechazada':
      return <Badge variant="aviso">No autorizó</Badge>
    case 'sin-respuesta':
      return <Badge>Respuesta no registrada</Badge>
    case 'sin-firma':
      return <Badge variant="aviso">Pendiente</Badge>
  }
}

/** Título y explicación de por qué no se pueden tomar fotos. */
export function motivoBloqueo(a: EstadoAutorizacion): { titulo: string; texto: string } {
  switch (a.estado) {
    case 'rechazada':
      return {
        titulo: 'El paciente no autorizó las fotografías',
        texto: `El ${formatFecha(a.firmado_en)} firmó que no autoriza fotos. El tratamiento sí se puede realizar. Si cambió de opinión, debe firmar una nueva autorización.`,
      }
    case 'sin-respuesta':
      return {
        titulo: 'No se sabe si el paciente autorizó las fotografías',
        texto:
          'La autorización está firmada, pero el sistema no guardó si respondió Sí o No. Por seguridad no se toman fotos hasta que se registre la respuesta.',
      }
    default:
      return {
        titulo: 'Falta la autorización de fotografías',
        texto: 'No se pueden tomar fotos sin la firma del paciente. Pide que firme la autorización en la tablet.',
      }
  }
}

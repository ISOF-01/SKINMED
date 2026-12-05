/**
 * Guarda un archivo que se pidió con el token de la sesión (no basta un enlace): crea un <a download>
 * temporal. La URL se libera después porque algunos navegadores todavía leen el archivo tras el clic.
 */
export function descargarArchivo(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

"""Consentimientos firmados y fotografías clínicas. Los archivos van al bucket de Neon (o a disco); la base guarda solo la ruta."""
import base64
import binascii
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Path, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app import storage
from app.pdf import carta_pdf
from app.database import get_db
from app.models import Consentimiento, Fotografia, NotaEvolucion, Paciente, SesionFoto, Usuario
from app.schemas import ConsentimientoIn, ConsentimientoOut, FotografiaOut, SesionFotoIn, SesionFotoOut
from app.security import medico_actual
from app.utils import cerrar_revaloraciones_de_hoy, exigir_autorizacion_fotos, obtener_paciente, registrar

router = APIRouter(tags=["Consentimientos y fotografías"])

MAX_FIRMA = 2 * 1024 * 1024
MAX_FOTO = 10 * 1024 * 1024


def _decodificar_firma(texto: str) -> bytes:
    if texto.startswith("data:"):
        texto = texto.split(",", 1)[-1]
    try:
        contenido = base64.b64decode(texto, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "La firma no es base64 válido")
    if storage.extension_de(contenido) != "png":
        raise HTTPException(422, "La firma debe ser una imagen PNG")
    if len(contenido) > MAX_FIRMA:
        raise HTTPException(413, "La firma excede 2 MB")
    return contenido


def _enviar(ruta: str) -> Response:
    contenido = storage.leer(ruta)
    if contenido is None:
        raise HTTPException(404, "El archivo no está en el almacenamiento")
    return Response(contenido, media_type=storage.tipo_de(ruta), headers={"Cache-Control": "private, no-store"})


# ---------- Consentimientos ----------
@router.get("/pacientes/{paciente_id}/consentimientos", response_model=list[ConsentimientoOut],
            summary="Consentimientos firmados del paciente")
def listar_consentimientos(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id)
    filas = db.scalars(select(Consentimiento).where(Consentimiento.paciente_id == paciente_id)
                       .order_by(Consentimiento.fecha_firma.desc())).all()
    registrar(db, usuario, "consulta", "consentimientos", None, paciente_id)
    db.commit()
    return filas


@router.post("/pacientes/{paciente_id}/consentimientos", response_model=ConsentimientoOut, status_code=201,
             summary="Registra un consentimiento firmado (tipo 'tratamiento' o 'fotografia'), con lugar y testigos")
def crear_consentimiento(paciente_id: int, datos: ConsentimientoIn, db: Session = Depends(get_db),
                         usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id, escritura=True)
    # Se validan todas las firmas antes de guardar ninguna.
    firmas = {"paciente": _decodificar_firma(datos.firma_base64)}
    for n in (1, 2):
        texto = getattr(datos, f"testigo{n}_firma_base64")
        if texto is not None:
            firmas[f"testigo{n}"] = _decodificar_firma(texto)
    rutas = {}
    try:
        for quien, contenido in firmas.items():
            ruta = f"firmas/{paciente_id}/{uuid.uuid4().hex}.png"
            storage.guardar(ruta, contenido)
            rutas[quien] = ruta
        consentimiento = Consentimiento(paciente_id=paciente_id, medico_id=usuario.id, tipo=datos.tipo,
                                        tratamiento=datos.tratamiento, respuesta=datos.respuesta,
                                        texto_carta=datos.texto_carta, firma_ruta=rutas["paciente"],
                                        medico_nombre=usuario.nombre, medico_cedula=usuario.cedula_profesional,
                                        lugar=datos.lugar,
                                        testigo1_nombre=datos.testigo1_nombre, testigo1_firma_ruta=rutas.get("testigo1"),
                                        testigo2_nombre=datos.testigo2_nombre, testigo2_firma_ruta=rutas.get("testigo2"))
        db.add(consentimiento)
        db.flush()
        db.refresh(consentimiento)
        registrar(db, usuario, "alta", "consentimientos", consentimiento.id, paciente_id, {"tipo": datos.tipo})
        db.commit()
    except BaseException:
        # Si la carta no quedó en la base, sus firmas no deben quedar sueltas en el almacenamiento.
        db.rollback()
        for ruta in rutas.values():
            storage.borrar(ruta)
        raise
    return consentimiento


@router.get("/consentimientos/{consentimiento_id}/firma", summary="Imagen PNG de la firma")
def ver_firma(consentimiento_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    c = db.get(Consentimiento, consentimiento_id)
    if c is None:
        raise HTTPException(404, "Consentimiento no encontrado")
    registrar(db, usuario, "consulta", "consentimientos", c.id, c.paciente_id)
    db.commit()
    return _enviar(c.firma_ruta)


@router.get("/consentimientos/{consentimiento_id}/testigos/{numero}/firma", summary="Imagen PNG de la firma de un testigo")
def ver_firma_testigo(consentimiento_id: int, numero: int = Path(ge=1, le=2), db: Session = Depends(get_db),
                      usuario: Usuario = Depends(medico_actual)):
    c = db.get(Consentimiento, consentimiento_id)
    if c is None:
        raise HTTPException(404, "Consentimiento no encontrado")
    ruta = getattr(c, f"testigo{numero}_firma_ruta")
    if ruta is None:
        raise HTTPException(404, f"La carta no tiene testigo {numero}")
    registrar(db, usuario, "consulta", "consentimientos", c.id, c.paciente_id)
    db.commit()
    return _enviar(ruta)


@router.get("/consentimientos/{consentimiento_id}/pdf", summary="Carta firmada en PDF (texto, datos y firmas)",
            response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def descargar_pdf(consentimiento_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    c = db.get(Consentimiento, consentimiento_id)
    if c is None:
        raise HTTPException(404, "Consentimiento no encontrado")
    paciente = db.get(Paciente, c.paciente_id)
    firmas = {"paciente": storage.leer(c.firma_ruta)}
    for n in (1, 2):
        ruta = getattr(c, f"testigo{n}_firma_ruta")
        if ruta:
            firmas[f"testigo{n}"] = storage.leer(ruta)
    contenido = carta_pdf(c, paciente, firmas)
    registrar(db, usuario, "consulta", "consentimientos", c.id, c.paciente_id, {"pdf": True})
    db.commit()
    nombre = f"consentimiento-{paciente.folio}-{c.id}.pdf"
    return Response(contenido, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{nombre}"', "Cache-Control": "private, no-store"})


# ---------- Sesiones de fotos ----------
@router.get("/pacientes/{paciente_id}/sesiones-foto", response_model=list[SesionFotoOut],
            summary="Galería: sesiones de fotos del paciente (sirve para el antes y después)")
def galeria(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id)
    sesiones = db.scalars(select(SesionFoto).where(SesionFoto.paciente_id == paciente_id)
                          .options(selectinload(SesionFoto.fotografias))
                          .order_by(SesionFoto.fecha, SesionFoto.id)).all()
    registrar(db, usuario, "consulta", "sesiones_foto", None, paciente_id)
    db.commit()
    return sesiones


@router.post("/pacientes/{paciente_id}/sesiones-foto", response_model=SesionFotoOut, status_code=201,
             summary="Abre una sesión de fotos. Se bloquea si no hay consentimiento de fotografía")
def crear_sesion(paciente_id: int, datos: SesionFotoIn, db: Session = Depends(get_db),
                 usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id, escritura=True)
    exigir_autorizacion_fotos(db, paciente_id)
    if datos.nota_id is not None:
        nota = db.get(NotaEvolucion, datos.nota_id)
        if nota is None or nota.paciente_id != paciente_id:
            raise HTTPException(422, "La nota no existe o pertenece a otro paciente")
    sesion = SesionFoto(paciente_id=paciente_id, medico_id=usuario.id, nota_id=datos.nota_id)
    db.add(sesion)
    db.flush()
    registrar(db, usuario, "alta", "sesiones_foto", sesion.id, paciente_id)
    if datos.nota_id is None:
        # Fotos de seguimiento: el paciente vino a su revaloración, así que la cita de hoy ya está atendida.
        cerrar_revaloraciones_de_hoy(db, usuario, paciente_id, "fotos de revaloración")
    db.commit()
    return db.scalar(select(SesionFoto).where(SesionFoto.id == sesion.id)
                     .options(selectinload(SesionFoto.fotografias)).execution_options(populate_existing=True))


@router.post("/sesiones-foto/{sesion_id}/fotografias", response_model=FotografiaOut, status_code=201,
             summary="Sube la foto de un ángulo (frente, perfil_derecho, perfil_izquierdo). Un ángulo por sesión")
async def subir_foto(
    sesion_id: int,
    angulo: Literal["frente", "perfil_derecho", "perfil_izquierdo"] = Form(...),
    archivo: UploadFile = File(..., description="JPG o PNG, máximo 10 MB"),
    db: Session = Depends(get_db),
    usuario: Usuario = Depends(medico_actual),
):
    sesion = db.get(SesionFoto, sesion_id)
    if sesion is None:
        raise HTTPException(404, "Sesión de fotos no encontrada")
    obtener_paciente(db, sesion.paciente_id, escritura=True)
    exigir_autorizacion_fotos(db, sesion.paciente_id)
    contenido = await archivo.read(MAX_FOTO + 1)
    if len(contenido) > MAX_FOTO:
        raise HTTPException(413, "La foto excede 10 MB")
    extension = storage.extension_de(contenido)
    if extension is None:
        raise HTTPException(422, "El archivo debe ser una imagen JPG o PNG")
    if db.scalar(select(Fotografia.id).where(Fotografia.sesion_id == sesion_id, Fotografia.angulo == angulo)):
        raise HTTPException(409, f"Esta sesión ya tiene la foto de '{angulo}'")
    # Nombre único por subida: si dos llegan a la vez para el mismo ángulo, ninguna pisa el archivo de la otra.
    ruta = f"fotos/{sesion.paciente_id}/{sesion.id}/{angulo}-{uuid.uuid4().hex}.{extension}"
    await run_in_threadpool(storage.guardar, ruta, contenido)  # la subida al bucket no bloquea al servidor
    try:
        foto = Fotografia(sesion_id=sesion_id, angulo=angulo, ruta_archivo=ruta)
        db.add(foto)
        db.flush()
        db.refresh(foto)
        registrar(db, usuario, "alta", "fotografias", foto.id, sesion.paciente_id, {"angulo": angulo})
        db.commit()
    except BaseException as e:
        db.rollback()
        await run_in_threadpool(storage.borrar, ruta)
        if isinstance(e, IntegrityError):  # UNIQUE (sesion_id, angulo): la otra subida ganó
            raise HTTPException(409, f"Esta sesión ya tiene la foto de '{angulo}'")
        raise
    return foto


@router.get("/fotografias/{foto_id}/archivo", summary="Imagen de la fotografía")
def ver_foto(foto_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    foto = db.get(Fotografia, foto_id)
    if foto is None:
        raise HTTPException(404, "Fotografía no encontrada")
    sesion = db.get(SesionFoto, foto.sesion_id)
    registrar(db, usuario, "consulta", "fotografias", foto.id, sesion.paciente_id)
    db.commit()
    return _enviar(foto.ruta_archivo)

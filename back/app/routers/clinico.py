"""Historia clínica, notas de evolución (con procedimientos) y bitácora de consultas del expediente."""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import HistoriaClinica, HistoriaClinicaVersion, NotaEvolucion, Procedimiento, Usuario
from app.pdf_historia import historia_pdf
from app.schemas import HistoriaIn, HistoriaOut, HistoriaVersionOut, NotaIn, NotaOut
from app.security import medico_actual
from app.utils import (aplicar_cambios, exigir_consentimiento_tratamiento, guardar_version_historia, obtener_paciente,
                       registrar)

router = APIRouter(tags=["Expediente clínico"])


def _historia(db: Session, paciente_id: int) -> HistoriaClinica | None:
    return db.scalar(select(HistoriaClinica).where(HistoriaClinica.paciente_id == paciente_id)
                     .options(selectinload(HistoriaClinica.medico)).execution_options(populate_existing=True))


def _nota(db: Session, nota_id: int) -> NotaEvolucion | None:
    return db.scalar(select(NotaEvolucion).where(NotaEvolucion.id == nota_id)
                     .options(selectinload(NotaEvolucion.procedimientos), selectinload(NotaEvolucion.medico))
                     .execution_options(populate_existing=True))


# ---------- Historia clínica (una por paciente) ----------
@router.get("/pacientes/{paciente_id}/historia-clinica", response_model=HistoriaOut, summary="Historia clínica del paciente")
def ver_historia(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id)
    historia = _historia(db, paciente_id)
    if historia is None:
        raise HTTPException(404, "El paciente aún no tiene historia clínica")
    registrar(db, usuario, "consulta", "historias_clinicas", historia.id, paciente_id)
    db.commit()
    return historia


@router.get("/pacientes/{paciente_id}/historia-clinica/pdf", response_class=Response,
            responses={200: {"content": {"application/pdf": {}}}, 404: {"description": "Sin historia clínica"}},
            summary="Historia clínica en PDF con el formato en papel (Hoja 1 y Hoja 2)")
def descargar_historia_pdf(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id)
    historia = _historia(db, paciente_id)
    if historia is None:
        raise HTTPException(404, "El paciente aún no tiene historia clínica")
    contenido = historia_pdf(historia, paciente, HistoriaOut.model_validate(historia).imc)
    registrar(db, usuario, "consulta", "historias_clinicas", historia.id, paciente_id, {"pdf": True})
    db.commit()
    return Response(contenido, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="historia-clinica-{paciente.folio}.pdf"',
                             "Cache-Control": "private, no-store"})


@router.post("/pacientes/{paciente_id}/historia-clinica", response_model=HistoriaOut, status_code=201,
             summary="Crea la historia clínica (solo una por paciente)")
def crear_historia(paciente_id: int, datos: HistoriaIn, db: Session = Depends(get_db),
                   usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id, escritura=True)
    if _historia(db, paciente_id):
        raise HTTPException(409, "El paciente ya tiene historia clínica; usa PATCH para modificarla")
    # mode="json": las fechas de los antecedentes (FUM, drogas) se guardan como texto ISO dentro del JSONB
    historia = HistoriaClinica(**datos.model_dump(mode="json"), paciente_id=paciente_id, medico_id=usuario.id)
    db.add(historia)
    db.flush()
    registrar(db, usuario, "alta", "historias_clinicas", historia.id, paciente_id)
    db.commit()
    return _historia(db, paciente_id)


@router.patch("/pacientes/{paciente_id}/historia-clinica", response_model=HistoriaOut,
              summary="Modifica la historia clínica (queda en la bitácora)")
def editar_historia(paciente_id: int, datos: HistoriaIn, db: Session = Depends(get_db),
                    usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id, escritura=True)
    historia = _historia(db, paciente_id)
    if historia is None:
        raise HTTPException(404, "El paciente aún no tiene historia clínica")
    cambios = datos.model_dump(mode="json", exclude_unset=True)
    guardar_version_historia(db, historia, usuario, cambios)  # antes de cambiar: cómo estaba
    campos = aplicar_cambios(historia, cambios)
    if campos:
        registrar(db, usuario, "modificacion", "historias_clinicas", historia.id, paciente_id, {"campos": campos})
    db.commit()
    return _historia(db, paciente_id)


@router.get("/pacientes/{paciente_id}/historia-clinica/versiones", response_model=list[HistoriaVersionOut],
            summary="Versiones anteriores de la historia clínica (cómo estaba antes de cada cambio), la más reciente primero")
def versiones_historia(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id)
    filas = db.execute(
        select(HistoriaClinicaVersion, Usuario.nombre).join(Usuario, Usuario.id == HistoriaClinicaVersion.usuario_id)
        .where(HistoriaClinicaVersion.paciente_id == paciente_id)
        .order_by(HistoriaClinicaVersion.fecha.desc(), HistoriaClinicaVersion.id.desc())
    ).all()
    registrar(db, usuario, "consulta", "historias_clinicas_versiones", None, paciente_id)
    db.commit()
    return [HistoriaVersionOut(id=v.id, historia_id=v.historia_id, usuario_id=v.usuario_id, usuario_nombre=nombre,
                               fecha=v.fecha, campos=v.campos, datos=v.datos) for v, nombre in filas]


# ---------- Notas de evolución ----------
@router.get("/pacientes/{paciente_id}/notas", response_model=list[NotaOut],
            summary="Expediente: notas de evolución del paciente, de la más reciente a la más antigua")
def listar_notas(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    obtener_paciente(db, paciente_id)
    notas = db.scalars(select(NotaEvolucion).where(NotaEvolucion.paciente_id == paciente_id)
                       .options(selectinload(NotaEvolucion.procedimientos), selectinload(NotaEvolucion.medico))
                       .order_by(NotaEvolucion.fecha.desc(), NotaEvolucion.id.desc())).all()
    registrar(db, usuario, "consulta", "notas_evolucion", None, paciente_id)
    db.commit()
    return notas


@router.post("/pacientes/{paciente_id}/notas", response_model=NotaOut, status_code=201,
             summary="Nueva consulta: crea la nota con sus procedimientos (409 si alguno no tiene consentimiento firmado). Las notas no se editan")
def crear_nota(paciente_id: int, datos: NotaIn, db: Session = Depends(get_db),
               usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id, escritura=True)
    if datos.corrige_nota_id is not None:
        original = db.get(NotaEvolucion, datos.corrige_nota_id)
        if original is None or original.paciente_id != paciente.id:
            raise HTTPException(422, "La nota a corregir no existe o pertenece a otro paciente")
    # Regla de negocio: no se registra un procedimiento sin su carta de consentimiento firmada.
    exigir_consentimiento_tratamiento(db, paciente.id, [p.producto for p in datos.procedimientos])
    nota = NotaEvolucion(**datos.model_dump(exclude={"procedimientos"}), paciente_id=paciente.id, medico_id=usuario.id)
    nota.procedimientos = [Procedimiento(**p.model_dump()) for p in datos.procedimientos]
    db.add(nota)
    db.flush()
    detalle = {"corrige_nota_id": datos.corrige_nota_id} if datos.corrige_nota_id else None
    registrar(db, usuario, "alta", "notas_evolucion", nota.id, paciente.id, detalle)
    db.commit()
    return _nota(db, nota.id)


@router.get("/notas/{nota_id}", response_model=NotaOut, summary="Detalle de una nota con sus procedimientos")
def ver_nota(nota_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    nota = _nota(db, nota_id)
    if nota is None:
        raise HTTPException(404, "Nota no encontrada")
    registrar(db, usuario, "consulta", "notas_evolucion", nota.id, nota.paciente_id)
    db.commit()
    return nota

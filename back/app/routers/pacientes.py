from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cita, NotaEvolucion, Paciente, Usuario
from app.schemas import PacienteIn, PacienteListItem, PacienteOut, PacienteUpdate
from app.security import medico_actual
from app.utils import aplicar_cambios, obtener_paciente, registrar

router = APIRouter(prefix="/pacientes", tags=["Pacientes"])


@router.get("", response_model=list[PacienteListItem],
            summary="Lista de pacientes (con última visita y próxima revaloración)")
def listar(
    q: str | None = Query(None, description="Busca por nombre, apellidos o folio"),
    activo: bool | None = Query(True, description="true = activos, false = dados de baja, omitir = todos"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: Usuario = Depends(medico_actual),
):
    proxima = (
        select(func.min(Cita.fecha_hora))
        .where(Cita.paciente_id == Paciente.id, Cita.tipo == "revaloracion",
               Cita.estado == "programada", Cita.fecha_hora > func.now())
        .correlate(Paciente)
        .scalar_subquery()
    )
    ultima = (
        select(func.max(NotaEvolucion.fecha))
        .where(NotaEvolucion.paciente_id == Paciente.id)
        .correlate(Paciente)
        .scalar_subquery()
    )
    stmt = select(Paciente, proxima.label("proxima_revaloracion"), ultima.label("ultima_visita"))
    if activo is not None:
        stmt = stmt.where(Paciente.activo == activo)
    if q:
        # % y _ son comodines de LIKE: se escapan para que "%" o "_" se busquen como texto.
        texto = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        patron = f"%{texto}%"
        stmt = stmt.where(or_(func.concat(Paciente.nombre, " ", Paciente.apellidos).ilike(patron, escape="\\"),
                              Paciente.folio.ilike(patron, escape="\\")))
    stmt = stmt.order_by(Paciente.apellidos, Paciente.nombre).limit(limit).offset(offset)
    return [PacienteListItem(**PacienteOut.model_validate(p).model_dump(), proxima_revaloracion=prox, ultima_visita=ult)
            for p, prox, ult in db.execute(stmt).all()]


@router.post("", response_model=PacienteOut, status_code=201, summary="Alta de paciente (el folio se genera solo)")
def crear(datos: PacienteIn, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    paciente = Paciente(**datos.model_dump())
    db.add(paciente)
    db.flush()
    db.refresh(paciente)
    registrar(db, usuario, "alta", "pacientes", paciente.id, paciente.id, {"folio": paciente.folio})
    db.commit()
    return paciente


@router.get("/{paciente_id}", response_model=PacienteOut, summary="Ficha del paciente")
def ver(paciente_id: int, db: Session = Depends(get_db), usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id)
    registrar(db, usuario, "consulta", "pacientes", paciente.id, paciente.id)
    db.commit()
    return paciente


@router.patch("/{paciente_id}", response_model=PacienteOut,
              summary="Edita datos del paciente o lo da de baja (activo=false). Nunca se borra")
def editar(paciente_id: int, datos: PacienteUpdate, db: Session = Depends(get_db),
           usuario: Usuario = Depends(medico_actual)):
    paciente = obtener_paciente(db, paciente_id)
    campos = aplicar_cambios(paciente, datos.model_dump(exclude_unset=True), ("nombre", "apellidos", "activo"))
    if campos:
        registrar(db, usuario, "modificacion", "pacientes", paciente.id, paciente.id, {"campos": campos})
    db.commit()
    return paciente
